/**
 * Account deletion contract (SPEC §9 `DELETE /api/account`, §12): the
 * account is marked deleted at once, kept for a grace period during which
 * signing in with the right credentials offers to cancel, then purged with
 * all its data.
 */
import type { ApiErrorBody } from './auth.js'

/** Days between the deletion request and the purge of the account. */
export const accountDeletionGraceDays = 30

const dayMs = 24 * 60 * 60 * 1000

/**
 * Body of `DELETE /api/account`: the current password, plus a TOTP code or
 * a recovery code when the account has two-factor authentication.
 */
export interface DeleteAccountInput {
  password: string
  code?: string
  recoveryCode?: string
}

/** Answer of `DELETE /api/account`: when the account and its data will be purged. */
export interface AccountDeletionResponse {
  /** ISO 8601 date-time of the purge. */
  purgeAt: string
}

/** Error codes of the account deletion API (`{ message, code }` bodies). */
export const accountDeletionErrorCodes = {
  /**
   * HTTP 403 on a sign-in with the right credentials (and code) of an
   * account waiting for its purge. No session is open; the body carries
   * `purgeAt` and `POST /api/account/restore` cancels the deletion.
   */
  pendingDeletion: 'E_ACCOUNT_PENDING_DELETION',
  /**
   * HTTP 401 on `POST /api/account/restore` with no recent sign-in of a
   * pending account in this session (never made, or too old): sign in again.
   */
  restoreExpired: 'E_ACCOUNT_RESTORE_EXPIRED',
} as const
export type AccountDeletionErrorCode =
  (typeof accountDeletionErrorCodes)[keyof typeof accountDeletionErrorCodes]

/** Body of the `E_ACCOUNT_PENDING_DELETION` error. */
export interface AccountPendingDeletionBody extends ApiErrorBody {
  code: typeof accountDeletionErrorCodes.pendingDeletion
  /** ISO 8601 date-time of the purge. */
  purgeAt: string
}

/** Minutes a sign-in of a pending account may take to cancel the deletion. */
export const accountRestoreMinutes = 10

/** When an account deleted at `deletedAt` is purged. */
export function accountPurgeDate(deletedAt: Date): Date {
  return new Date(deletedAt.getTime() + accountDeletionGraceDays * dayMs)
}

/** Whether an account deleted at `deletedAt` is due for its purge at `now`. */
export function isAccountDueForPurge(deletedAt: Date, now: Date): boolean {
  return accountPurgeDate(deletedAt).getTime() <= now.getTime()
}

/** Whether an API error body is the pending-deletion refusal of a sign-in. */
export function isAccountPendingDeletionBody(body: unknown): body is AccountPendingDeletionBody {
  if (typeof body !== 'object' || body === null) return false
  const { code, purgeAt } = body as Record<string, unknown>
  return code === accountDeletionErrorCodes.pendingDeletion && typeof purgeAt === 'string'
}
