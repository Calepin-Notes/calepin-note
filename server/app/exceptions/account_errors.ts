import type { DateTime } from 'luxon'
import { accountDeletionErrorCodes } from '@calepin/shared'
import DomainException from '#exceptions/domain_exception'

/**
 * A sign-in with the right credentials (and code) of an account waiting for
 * its purge: no session is open. The body carries the purge date; the
 * deletion may be cancelled with `POST /api/account/restore`.
 */
export class AccountPendingDeletionError extends DomainException {
  constructor(
    readonly purgeAt: DateTime,
    message: string = 'This account is scheduled for deletion'
  ) {
    super(message, { status: 403, code: accountDeletionErrorCodes.pendingDeletion })
  }

  override get details(): Record<string, unknown> {
    return { purgeAt: this.purgeAt.toUTC().toISO() }
  }
}

/**
 * `POST /api/account/restore` without a recent sign-in of a pending account
 * in this session, or once the account is gone: sign in again.
 */
export class AccountRestoreExpiredError extends DomainException {
  constructor(message: string = 'Sign in again') {
    super(message, { status: 401, code: accountDeletionErrorCodes.restoreExpired })
  }
}
