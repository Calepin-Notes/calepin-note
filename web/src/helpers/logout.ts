import { ApiError } from '@/api/errors'

export type LogoutOutcome = 'closed' | 'retry'

/**
 * What a failed `POST /api/auth/logout` means. Unreachable server (offline,
 * 5xx): the session may still be open, retry later. Any other answer (401
 * expired, 403 stale CSRF token…): there is nothing more to close. Either
 * way the local sign-out goes on.
 */
export function logoutFailureOutcome(error: unknown): LogoutOutcome {
  if (!(error instanceof ApiError)) return 'retry'
  return error.isNetworkError || error.status >= 500 ? 'retry' : 'closed'
}
