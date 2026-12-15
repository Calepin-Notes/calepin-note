import { inject } from '@adonisjs/core'
import { HttpContext } from '@adonisjs/core/http'
import type User from '#models/user'
import Clock from '#services/clock'
import TotpSecretVault from '#services/totp_secret_vault'
import AccountRestoreSession from '#services/account_restore_session'
import UserSessions from '#services/user_sessions'
import { twoFactorSessionKeys } from '#constants/two_factor'
import { purgeDateOf } from '#helpers/account_deletion'
import { AccountPendingDeletionError } from '#exceptions/account_errors'
import {
  isChallengeFresh,
  isSetupFresh,
  parsePendingSetup,
  parsePendingSignIn,
} from '#helpers/two_factor'
import {
  TwoFactorAlreadyEnabledError,
  TwoFactorChallengeExpiredError,
  TwoFactorSetupExpiredError,
} from '#exceptions/two_factor_errors'

/**
 * What two-factor authentication keeps in the session of the current
 * request, server-side, between two calls: the sign-in whose password was
 * accepted and which waits for its code, and the secret of an enrolment
 * that waits for its first code.
 */
@inject()
export default class TwoFactorSession {
  constructor(
    private ctx: HttpContext,
    private clock: Clock,
    private vault: TotpSecretVault,
    private restore: AccountRestoreSession,
    private sessions: UserSessions
  ) {}

  /**
   * Remembers that this user's password was accepted, without signing
   * them in. The session id changes, as it does on a sign-in.
   */
  startSignIn(user: User): void {
    this.ctx.session.regenerate()
    this.ctx.session.put(twoFactorSessionKeys.signIn, {
      userId: user.id,
      startedAt: this.clock.now(),
    })
  }

  /**
   * Id of the user whose sign-in waits for its second step. Throws
   * `TwoFactorChallengeExpiredError` when there is none or it is older
   * than `twoFactorChallengeMinutes`.
   */
  signInUserId(): string {
    const pending = parsePendingSignIn(this.ctx.session.get(twoFactorSessionKeys.signIn))
    if (!pending || !isChallengeFresh(pending.startedAt, this.clock.now())) {
      throw new TwoFactorChallengeExpiredError()
    }
    return pending.userId
  }

  /** Forgets a sign-in left waiting. */
  clearSignIn(): void {
    this.ctx.session.forget(twoFactorSessionKeys.signIn)
  }

  /**
   * Opens the session of a user who passed the second step: the pending
   * sign-in is forgotten and the session id changes. The session is tagged
   * as the user's (a password change closes the others).
   *
   * An account waiting for its purge gets no session: the sign-in is kept
   * for « Cancel deletion » (`AccountRestoreSession`) and
   * `AccountPendingDeletionError` is thrown.
   */
  async open(user: User): Promise<void> {
    this.clearSignIn()
    if (user.deletedAt) {
      this.restore.start(user)
      throw new AccountPendingDeletionError(purgeDateOf(user.deletedAt))
    }
    this.restore.clear()
    this.ctx.session.regenerate()
    await this.ctx.auth.use('web').login(user)
    await this.sessions.tagCurrent(user)
  }

  /**
   * Keeps the secret of an enrolment until its confirmation: encrypted,
   * bound to the account, for `twoFactorSetupMinutes`. A new setup
   * replaces the previous one.
   */
  startSetup(user: User, secret: string): void {
    this.ctx.session.put(twoFactorSessionKeys.setup, {
      userId: user.id,
      encryptedSecret: this.vault.seal(user.id, secret),
      startedAt: this.clock.now(),
    })
  }

  /**
   * The secret of the user's pending enrolment. Throws
   * `TwoFactorAlreadyEnabledError` when the account has it on already,
   * `TwoFactorSetupExpiredError` when there is no pending enrolment, it
   * expired or it was started by another account.
   */
  setupSecret(user: User): string {
    if (user.isTwoFactorEnabled) {
      throw new TwoFactorAlreadyEnabledError()
    }
    const pending = parsePendingSetup(this.ctx.session.get(twoFactorSessionKeys.setup))
    const isUsable =
      pending?.userId === user.id && isSetupFresh(pending.startedAt, this.clock.now())
    const secret = isUsable ? this.vault.open(user.id, pending.encryptedSecret) : null
    if (secret === null) {
      throw new TwoFactorSetupExpiredError()
    }
    return secret
  }

  /** Forgets the pending enrolment. */
  clearSetup(): void {
    this.ctx.session.forget(twoFactorSessionKeys.setup)
  }
}
