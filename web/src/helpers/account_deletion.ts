import { isAccountPendingDeletionBody } from '@calepin/shared'
import { ApiError } from '@/api/errors'

/**
 * The purge date (ISO 8601) of a sign-in refused because the account waits
 * for its purge, or `null` for any other outcome.
 */
export function pendingDeletionPurgeAt(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null
  const body = { ...error.details, code: error.code, message: '' }
  return isAccountPendingDeletionBody(body) ? body.purgeAt : null
}

/** Query parameter of the login page telling that the account was just deleted. */
export const deletedAccountQueryKey = 'deleted'

/** The purge date carried by the login page's query, when it is a real date. */
export function purgeDateFromQuery(value: unknown): string | null {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) return null
  return value
}
