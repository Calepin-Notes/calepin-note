import { syncErrorCodes } from '@calepin/shared'
import { ApiError } from '@/api/errors'

/**
 * What the upload queue does after a failed `PUT` or `DELETE`:
 * - `retry`: the network, the server (5xx, 429) or the order of things
 *   (404: the note is not on the server yet) is at fault; the whole file is
 *   sent again after a backoff, which is the resume;
 * - `halt`: the session expired (401) or belongs to another account: the
 *   queue stops until the next sign-in, files are kept;
 * - `failed`: the server refuses this file for good (too large, wrong type,
 *   quota, id already used by another file): it is not retried.
 */
export type UploadFailure = 'retry' | 'halt' | 'failed'

export function classifyUploadError(error: unknown): UploadFailure {
  if (!(error instanceof ApiError)) return 'retry'
  if (error.isNetworkError || error.status >= 500 || error.status === 429 || error.status === 404)
    return 'retry'
  if (error.status === 401 || error.code === syncErrorCodes.sessionUserMismatch) return 'halt'
  return 'failed'
}

/** Whole-file retries of a 422 (bytes damaged on the way) before it is given up. */
export const maxChecksumRetries = 3

/** Attempts while the note of a file is still unknown to the server (404) before the file is given up. */
export const maxMissingNoteAttempts = 8
