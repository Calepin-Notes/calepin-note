import { inject } from '@adonisjs/core'
import { HttpContext } from '@adonisjs/core/http'
import type User from '#models/user'
import Clock from '#services/clock'
import { accountRestoreSessionKey } from '#constants/account_deletion'
import { isRestoreFresh, parsePendingRestore } from '#helpers/account_deletion'
import { AccountRestoreExpiredError } from '#exceptions/account_errors'

/**
 * The proof, kept server-side in the session of the current request, that
 * the credentials (and the two-factor code) of an account waiting for its
 * purge were just accepted. `POST /api/account/restore` reads it to cancel
 * the deletion: nothing secret goes to the client and the credentials are
 * not sent twice.
 */
@inject()
export default class AccountRestoreSession {
  constructor(
    private ctx: HttpContext,
    private clock: Clock
  ) {}

  /** Remembers the accepted sign-in, without opening a session. The session id changes. */
  start(user: User): void {
    this.ctx.session.regenerate()
    this.ctx.session.put(accountRestoreSessionKey, {
      userId: user.id,
      startedAt: this.clock.now(),
    })
  }

  /**
   * Id of the account whose sign-in waits for « Cancel deletion ». Throws
   * `AccountRestoreExpiredError` when there is none or it is older than
   * `accountRestoreMinutes`.
   */
  userId(): string {
    const pending = parsePendingRestore(this.ctx.session.get(accountRestoreSessionKey))
    if (!pending || !isRestoreFresh(pending.startedAt, this.clock.now())) {
      throw new AccountRestoreExpiredError()
    }
    return pending.userId
  }

  /** Forgets the pending restore. */
  clear(): void {
    this.ctx.session.forget(accountRestoreSessionKey)
  }
}
