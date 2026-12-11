import { inject } from '@adonisjs/core'
import hash from '@adonisjs/core/services/hash'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type {
  TwoFactorCodeInput,
  TwoFactorProtectedInput,
  TwoFactorSetupResponse,
} from '@calepin/shared'
import User from '#models/user'
import TotpService from '#services/totp_service'
import TotpSecretVault from '#services/totp_secret_vault'
import { normalizeEmail } from '#helpers/email'
import { generateRecoveryCodes } from '#helpers/two_factor'
import { type OperatorDisableOutcome, twoFactorAttempts } from '#constants/two_factor'
import { InvalidCredentialsError } from '#exceptions/auth_errors'
import {
  isWrongSecretError,
  InvalidTwoFactorCodeError,
  TwoFactorAlreadyEnabledError,
  TwoFactorChallengeExpiredError,
  TwoFactorNotEnabledError,
} from '#exceptions/two_factor_errors'

/**
 * Two-factor authentication (SPEC §8.8): enrolment, the second step of the
 * sign-in, recovery codes and turning it off. An account has it on when
 * `users.totp_secret` is set.
 *
 * Every check of a code or password counts against the account
 * (`twoFactorAttempts`), and a code is checked and spent under a row lock:
 * a TOTP time step or a recovery code is accepted once.
 */
@inject()
export default class TwoFactorService {
  constructor(
    private totp: TotpService,
    private vault: TotpSecretVault
  ) {}

  /**
   * First step of the enrolment: checks the password and answers a new
   * secret. Nothing is stored: the caller keeps the secret until
   * `confirmSetup`.
   */
  async beginSetup(user: User, password: string): Promise<TwoFactorSetupResponse> {
    if (user.isTwoFactorEnabled) {
      throw new TwoFactorAlreadyEnabledError()
    }
    await this.counted(user.id, () => this.assertPassword(user, password))
    const secret = this.totp.generateSecret()
    return { secret, otpauthUrl: this.totp.otpauthUrl(user.email, secret) }
  }

  /**
   * Turns two-factor authentication on once a code of the pending secret
   * is right, and answers the recovery codes, in clear this one time.
   */
  async confirmSetup(user: User, secret: string, code: string): Promise<string[]> {
    const recoveryCodes = await this.counted(user.id, () =>
      db.transaction(async (trx) => {
        const account = await this.lock(user.id, trx)
        if (!account || account.isTwoFactorEnabled) {
          throw new TwoFactorAlreadyEnabledError()
        }
        const step = await this.totp.check(secret, code)
        if (step === null) {
          throw new InvalidTwoFactorCodeError()
        }
        account.totpSecret = this.vault.seal(account.id, secret)
        account.totpLastStep = step
        const codes = await this.replaceRecoveryCodes(account)
        await account.save()
        return codes
      })
    )
    logger.info({ userId: user.id }, 'two-factor authentication enabled')
    return recoveryCodes
  }

  /**
   * New recovery codes, in clear this one time; the previous ones stop
   * working. Asks for the password and a code.
   */
  async regenerateRecoveryCodes(user: User, input: TwoFactorProtectedInput): Promise<string[]> {
    return this.confirmed(user, input, (account) => this.replaceRecoveryCodes(account))
  }

  /**
   * Turns two-factor authentication off: the secret and the recovery
   * codes are erased. Asks for the password and a code.
   */
  async disable(user: User, input: TwoFactorProtectedInput): Promise<void> {
    await this.confirmed(user, input, async (account) => this.clear(account))
    logger.info({ userId: user.id }, 'two-factor authentication disabled')
  }

  /**
   * Second step of the sign-in: answers the user whose password was
   * accepted when the TOTP or recovery code is right, and spends that code.
   */
  async verifySignIn(userId: string, input: TwoFactorCodeInput): Promise<User> {
    return this.counted(userId, () =>
      db.transaction(async (trx) => {
        const account = await this.lock(userId, trx)
        if (!account || account.deletedAt || !account.isTwoFactorEnabled) {
          throw new TwoFactorChallengeExpiredError()
        }
        await this.spendCode(account, input)
        await account.save()
        return account
      })
    )
  }

  /**
   * Operator action (`node ace two-factor:disable`): turns two-factor
   * authentication off for the account of this address, without any code.
   */
  async disableByEmail(email: string): Promise<OperatorDisableOutcome> {
    const user = await User.findBy('email', normalizeEmail(email))
    if (!user) {
      return 'unknown_account'
    }
    if (!user.isTwoFactorEnabled) {
      return 'not_enabled'
    }
    this.clear(user)
    await user.save()
    await this.attempts().delete(this.attemptsKey(user.id))
    logger.info({ userId: user.id }, 'two-factor authentication disabled by the operator')
    return 'disabled'
  }

  /**
   * Runs `change` on the locked account once the password and a code are
   * right, and saves it.
   */
  private async confirmed<T>(
    user: User,
    input: TwoFactorProtectedInput,
    change: (account: User) => Promise<T>
  ): Promise<T> {
    if (!user.isTwoFactorEnabled) {
      throw new TwoFactorNotEnabledError()
    }
    return this.counted(user.id, () =>
      db.transaction(async (trx) => {
        const account = await this.lock(user.id, trx)
        if (!account || !account.isTwoFactorEnabled) {
          throw new TwoFactorNotEnabledError()
        }
        await this.assertPassword(account, input.password)
        await this.spendCode(account, input)
        const result = await change(account)
        await account.save()
        return result
      })
    )
  }

  /**
   * Counts the attempt before it runs, so that parallel requests cannot
   * outrun the limit, and forgets the account's attempts when it succeeds.
   * A failure that is not a wrong password or code is not counted.
   * Beyond the limit: `E_TOO_MANY_REQUESTS`, and the account's codes are
   * blocked for `twoFactorAttempts.blockFor`.
   */
  private async counted<T>(userId: string, attempt: () => Promise<T>): Promise<T> {
    const attempts = this.attempts()
    const key = this.attemptsKey(userId)
    await attempts.consume(key)
    try {
      const result = await attempt()
      await attempts.delete(key)
      return result
    } catch (error) {
      // Only a wrong password or code is an attempt: anything else gives it back.
      if (!isWrongSecretError(error)) {
        await attempts.decrement(key)
      }
      throw error
    }
  }

  private attempts() {
    return limiter.use({
      requests: twoFactorAttempts.perAccount,
      duration: twoFactorAttempts.window,
      blockDuration: twoFactorAttempts.blockFor,
    })
  }

  private attemptsKey(userId: string): string {
    return `two_factor:${userId}`
  }

  private lock(userId: string, trx: TransactionClientContract): Promise<User | null> {
    return User.query({ client: trx }).where('id', userId).forUpdate().first()
  }

  private async assertPassword(user: User, password: string): Promise<void> {
    if (!(await hash.verify(user.password, password))) {
      throw new InvalidCredentialsError()
    }
  }

  /**
   * Accepts the TOTP or recovery code of the input on the locked account
   * and marks it used on the model (the caller saves), or throws.
   */
  private async spendCode(account: User, input: TwoFactorCodeInput): Promise<void> {
    if (input.recoveryCode !== undefined) {
      return this.spendRecoveryCode(account, input.recoveryCode)
    }
    const secret = this.vault.open(account.id, account.totpSecret ?? '')
    if (secret === null) {
      logger.error({ userId: account.id }, 'two-factor secret cannot be decrypted')
      throw new InvalidTwoFactorCodeError()
    }
    const step = await this.totp.check(secret, input.code ?? '', {
      afterStep: account.totpLastStep,
    })
    if (step === null) {
      throw new InvalidTwoFactorCodeError()
    }
    account.totpLastStep = step
  }

  /** Every stored hash is compared, whichever matches: the time tells nothing. */
  private async spendRecoveryCode(account: User, recoveryCode: string): Promise<void> {
    const hashes = account.recoveryCodes ?? []
    const matches = await Promise.all(hashes.map((hashed) => hash.verify(hashed, recoveryCode)))
    const used = matches.indexOf(true)
    if (used === -1) {
      throw new InvalidTwoFactorCodeError()
    }
    account.recoveryCodes = hashes.filter((_, index) => index !== used)
  }

  /** Puts a new set of hashed recovery codes on the model and answers them in clear. */
  private async replaceRecoveryCodes(account: User): Promise<string[]> {
    const codes = generateRecoveryCodes()
    account.recoveryCodes = await Promise.all(codes.map((code) => hash.make(code)))
    return codes
  }

  private clear(account: User): void {
    account.totpSecret = null
    account.recoveryCodes = null
    account.totpLastStep = null
  }
}
