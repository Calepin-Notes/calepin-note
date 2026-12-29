import { syncErrorCodes } from '@calepin/shared'
import { ApiError } from '@/api/errors'

/**
 * Why a sync cycle failed:
 * - `offline`: the network failed (retried with backoff);
 * - `auth`: the session expired (401): sync stops, the outbox is kept;
 * - `account`: the session cookie now belongs to another account
 *   (409 E_SESSION_USER_MISMATCH, another tab signed in as someone else):
 *   sync stops, the outbox is kept;
 * - `server`: any other HTTP error, 429 included (retried with backoff);
 * - `local`: the local database failed (IndexedDB error, storage quota),
 *   not the server (retried with backoff).
 */
export type SyncProblem = 'offline' | 'auth' | 'account' | 'server' | 'local'

export function classifySyncError(error: unknown): SyncProblem {
  if (!(error instanceof ApiError)) return 'local'
  if (error.isNetworkError) return 'offline'
  if (error.status === 401) return 'auth'
  return error.code === syncErrorCodes.sessionUserMismatch ? 'account' : 'server'
}

/** A problem after which the engine retries on its own. */
export function isRetryable(problem: SyncProblem): boolean {
  return problem !== 'auth' && problem !== 'account'
}

/** A failed push still lets the cycle pull (the server answers, and may hold newer data). */
export function pullsAfterPushFailure(problem: SyncProblem): boolean {
  return problem === 'server' || problem === 'local'
}

/** The wait the server asked for (429 with `Retry-After`), in ms; 0 when it asked for none. */
export function requestedWait(error: unknown): number {
  return error instanceof ApiError ? (error.retryAfterMs ?? 0) : 0
}

/** Statuses meaning the push body itself is refused, not the session or the rate. */
const refusedBodyStatuses = new Set([400, 413, 422])

/**
 * The server refused the push request because of its content (400, 413
 * payload too large, 422 validation): the batch is split to isolate the
 * faulty mutation (docs/sync-protocol.md "Lots refusés"). 401, 403, 409 and
 * 429 concern the session or the rate and never split a batch.
 */
export function isRefusedBatch(error: unknown): boolean {
  return error instanceof ApiError && refusedBodyStatuses.has(error.status)
}
