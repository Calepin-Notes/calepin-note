import { ApiError } from '@/api/errors'

/**
 * Why a sync cycle failed:
 * - `offline`: the network failed (retried with backoff);
 * - `auth`: the session expired (401), sync stops, the outbox is kept;
 * - `server`: any other HTTP error (retried with backoff).
 */
export type SyncProblem = 'offline' | 'auth' | 'server'

export function classifySyncError(error: unknown): SyncProblem {
  if (!(error instanceof ApiError)) return 'server'
  if (error.isNetworkError) return 'offline'
  return error.status === 401 ? 'auth' : 'server'
}

/** A problem after which the engine retries on its own. */
export function isRetryable(problem: SyncProblem): boolean {
  return problem !== 'auth'
}
