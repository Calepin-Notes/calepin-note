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
import type { AttemptCounter, CodeProof, NewRecoveryCodes, SignInAttempt } from '#types/two_factor'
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
 * Every check of a code or password is counted (`twoFactorAttempts`): the
 * second step of the sign-in per account and address, then per account;
 * the account routes on a counter of their own, which a sign-in cannot
 * reach. A code is spent under a row lock: a TOTP time step or a recovery
 * code is accepted once. The slow hashes (password, recovery codes) are
 * computed before the lock, which only holds cheap comparisons.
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
    await this.counted(this.accountCounters(user.id), () => this.assertPassword(user, password))
    const secret = this.totp.generateSecret()
    return { secret, otpauthUrl: this.totp.otpauthUrl(user.email, secret) }
  }

  /**
   * Turns two-factor authentication on once a code of the pending secret
   * is right, and answers the recovery codes, in clear this one time.
   */
  async confirmSetup(user: User, secret: string, code: string): Promise<string[]> {
    const recoveryCodes = await this.counted(this.accountCounters(user.id), async () => {
      if (user.isTwoFactorEnabled) {
        throw new TwoFactorAlreadyEnabledError()
      }
      const step = await this.totp.check(secret, code)
      if (step === null) {
        throw new InvalidTwoFactorCodeError()
      }
      const fresh = await this.newRecoveryCodes()
      await this.enable(user.id, { secret, step, recoveryHashes: fresh.hashes })
      return fresh.codes
    })
    logger.info({ userId: user.id }, 'two-factor authentication enabled')
    return recoveryCodes
  }

  /**
   * New recovery codes, in clear this one time; the previous ones stop
   * working. Asks for the password and a code.
   */
  async regenerateRecoveryCodes(user: User, input: TwoFactorProtectedInput): Promise<string[]> {
    return this.counted(this.accountCounters(user.id), async () => {
      const proof = await this.proveOwnership(user, input)
      const fresh = await this.newRecoveryCodes()
      await this.spendThen(proof, (account) => {
        account.recoveryCodes = fresh.hashes
      })
      return fresh.codes
    })
  }

  /**
   * Turns two-factor authentication off: the secret and the recovery
   * codes are erased. Asks for the password and a code.
   */
  async disable(user: User, input: TwoFactorProtectedInput): Promise<void> {
    await this.counted(this.accountCounters(user.id), async () => {
      const proof = await this.proveOwnership(user, input)
      await this.spendThen(proof, (account) => this.clear(account))
    })
    logger.info({ userId: user.id }, 'two-factor authentication disabled')
  }

  /**
   * Second step of the sign-in: answers the user whose password was
   * accepted when the TOTP or recovery code is right, and spends that code.
   * An account waiting for its purge passes too: opening the session
   * refuses it and offers to cancel the deletion.
   */
  async verifySignIn(attempt: SignInAttempt, input: TwoFactorCodeInput): Promise<User> {
    return this.counted(this.signInCounters(attempt), async () => {
      const account = await User.find(attempt.userId)
      if (!account || !account.isTwoFactorEnabled) {
        throw new TwoFactorChallengeExpiredError()
      }
      const proof = await this.precheckCode(account, input)
      return this.spendThen(proof, () => {}, new TwoFactorChallengeExpiredError())
    })
  }

  /**
   * Proves that the signed-in user is the account's owner before a
   * sensitive action (account deletion): the password, plus a TOTP or
   * recovery code when two-factor authentication is on, which is then
   * spent. Counted on the account routes' counter. Throws
   * `InvalidCredentialsError` or `InvalidTwoFactorCodeError`.
   */
  async confirmIdentity(user: User, input: TwoFactorProtectedInput): Promise<void> {
    await this.counted(this.accountCounters(user.id), async () => {
      if (!user.isTwoFactorEnabled) {
        await this.assertPassword(user, input.password)
        return
      }
      const proof = await this.proveOwnership(user, input)
      await this.spendThen(proof, () => {}, new InvalidTwoFactorCodeError())
    })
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
    await this.forgetAttempts(user.id)
    logger.info({ userId: user.id }, 'two-factor authentication disabled by the operator')
    return 'disabled'
  }

  /**
   * Checks the password and the code of an account action, before any
   * lock. Throws `TwoFactorNotEnabledError` when the account has it off.
   */
  private async proveOwnership(user: User, input: TwoFactorProtectedInput): Promise<CodeProof> {
    if (!user.isTwoFactorEnabled) {
      throw new TwoFactorNotEnabledError()
    }
    await this.assertPassword(user, input.password)
    return this.precheckCode(user, input)
  }

  /**
   * Checks the TOTP or recovery code against the account as it was read,
   * without spending it: a wrong code stops here, before any lock or new
   * hash. `spendThen` decides, under the lock, whether it still counts.
   */
  private async precheckCode(account: User, input: TwoFactorCodeInput): Promise<CodeProof> {
    const seen = { userId: account.id, passwordHash: account.password }
    if (input.recoveryCode !== undefined) {
      const recoveryHash = await this.matchRecoveryCode(account, input.recoveryCode)
      return { ...seen, recoveryHash }
    }
    const code = input.code ?? ''
    await this.acceptedStep(account, code)
    return { ...seen, totpCode: code }
  }

  /**
   * Spends the proven code on the locked account, applies `change` and
   * saves. The account must still be as the proof saw it: two-factor on
   * (`whenOff` otherwise), same password, code not spent meanwhile.
   */
  private async spendThen(
    proof: CodeProof,
    change: (account: User) => void,
    whenOff: Error = new TwoFactorNotEnabledError()
  ): Promise<User> {
    return db.transaction(async (trx) => {
      const account = await this.lock(proof.userId, trx)
      if (!account || !account.isTwoFactorEnabled) {
        throw whenOff
      }
      if (account.password !== proof.passwordHash) {
        throw new InvalidCredentialsError()
      }
      await this.spendCode(account, proof)
      change(account)
      await account.save()
      return account
    })
  }

  /** Stores the confirmed secret, unless the account got one meanwhile. */
  private async enable(
    userId: string,
    confirmed: { secret: string; step: number; recoveryHashes: string[] }
  ): Promise<void> {
    await db.transaction(async (trx) => {
      const account = await this.lock(userId, trx)
      if (!account || account.isTwoFactorEnabled) {
        throw new TwoFactorAlreadyEnabledError()
      }
      account.totpSecret = this.vault.seal(account.id, confirmed.secret)
      account.totpLastStep = confirmed.step
      account.recoveryCodes = confirmed.recoveryHashes
      await account.save()
    })
  }

  /**
   * Counts the attempt before it runs, so that parallel requests cannot
   * outrun the limit, and forgets the counted attempts when it succeeds.
   * A failure that is not a wrong password or code is not counted.
   * Beyond a limit: `E_TOO_MANY_REQUESTS`, for `twoFactorAttempts.blockFor`.
   */
  private async counted<T>(counters: AttemptCounter[], attempt: () => Promise<T>): Promise<T> {
    // One after the other: the narrowest counter refuses before the wider one is touched.
    for (const counter of counters) {
      await this.attempts(counter.requests).consume(counter.key)
    }
    try {
      const result = await attempt()
      await Promise.all(counters.map((c) => this.attempts(c.requests).delete(c.key)))
      return result
    } catch (error) {
      // Only a wrong password or code is an attempt: anything else gives it back.
      if (!isWrongSecretError(error)) {
        await Promise.all(counters.map((c) => this.attempts(c.requests).decrement(c.key)))
      }
      throw error
    }
  }

  private attempts(requests: number) {
    return limiter.use({
      requests,
      duration: twoFactorAttempts.window,
      blockDuration: twoFactorAttempts.blockFor,
    })
  }

  /**
   * Counters of the second step of a sign-in. One address is stopped after
   * a few wrong codes without closing the door to the others: whoever knows
   * the password cannot, from one address, keep the owner out. The whole
   * account has a wider limit, which bounds a guess spread over addresses.
   */
  private signInCounters(attempt: SignInAttempt): AttemptCounter[] {
    return [
      {
        key: `two_factor:sign_in:${attempt.userId}:ip:${attempt.ip}`,
        requests: twoFactorAttempts.signInPerAccountAndIp,
      },
      { key: this.signInKey(attempt.userId), requests: twoFactorAttempts.signInPerAccount },
    ]
  }

  /** Counter of the account routes: only a signed-in session reaches it. */
  private accountCounters(userId: string): AttemptCounter[] {
    return [{ key: this.accountKey(userId), requests: twoFactorAttempts.perAccount }]
  }

  private signInKey(userId: string): string {
    return `two_factor:sign_in:${userId}`
  }

  private accountKey(userId: string): string {
    return `two_factor:account:${userId}`
  }

  /** Account-wide counters; those of an address run out by themselves. */
  private async forgetAttempts(userId: string): Promise<void> {
    await Promise.all([
      this.attempts(twoFactorAttempts.signInPerAccount).delete(this.signInKey(userId)),
      this.attempts(twoFactorAttempts.perAccount).delete(this.accountKey(userId)),
    ])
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
   * Marks the proven code used on the locked account (the caller saves),
   * or throws when it was spent since the proof: only cheap comparisons.
   */
  private async spendCode(account: User, proof: CodeProof): Promise<void> {
    if (proof.recoveryHash !== undefined) {
      const hashes = account.recoveryCodes ?? []
      if (!hashes.includes(proof.recoveryHash)) {
        throw new InvalidTwoFactorCodeError()
      }
      account.recoveryCodes = hashes.filter((hashed) => hashed !== proof.recoveryHash)
      return
    }
    account.totpLastStep = await this.acceptedStep(account, proof.totpCode ?? '')
  }

  /** The time step of a TOTP code the account accepts now, or throws. */
  private async acceptedStep(account: User, code: string): Promise<number> {
    const secret = this.vault.open(account.id, account.totpSecret ?? '')
    if (secret === null) {
      logger.error({ userId: account.id }, 'two-factor secret cannot be decrypted')
      throw new InvalidTwoFactorCodeError()
    }
    const step = await this.totp.check(secret, code, { afterStep: account.totpLastStep })
    if (step === null) {
      throw new InvalidTwoFactorCodeError()
    }
    return step
  }

  /**
   * The stored hash of a recovery code, or throws. Every stored hash is
   * compared, whichever matches: the time tells nothing.
   */
  private async matchRecoveryCode(account: User, recoveryCode: string): Promise<string> {
    const hashes = account.recoveryCodes ?? []
    const matches = await Promise.all(hashes.map((hashed) => hash.verify(hashed, recoveryCode)))
    const matched = hashes[matches.indexOf(true)]
    if (matched === undefined) {
      throw new InvalidTwoFactorCodeError()
    }
    return matched
  }

  /** A new set of recovery codes, in clear and hashed. */
  private async newRecoveryCodes(): Promise<NewRecoveryCodes> {
    const codes = generateRecoveryCodes()
    const hashes = await Promise.all(codes.map((code) => hash.make(code)))
    return { codes, hashes }
  }

  private clear(account: User): void {
    account.totpSecret = null
    account.recoveryCodes = null
    account.totpLastStep = null
  }
}
