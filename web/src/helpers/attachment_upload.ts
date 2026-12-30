import { attachmentUrl, syncErrorCodes, type Attachment, type Note } from '@calepin/shared'
import { ApiError } from '@/api/errors'
import { backoffDelay, syncTimings } from './sync_timing'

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

/**
 * True when the failure of one file is the failure of the whole queue: no
 * network, no session, or too many requests (429: the limit is per user, the
 * next files would be refused in turn). Otherwise the other files go on.
 */
export function stopsUploadPass(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true
  return error.isNetworkError || error.status === 429 || classifyUploadError(error) === 'halt'
}

/** Whole-file retries of a 422 (bytes damaged on the way) before it is given up. */
export const maxChecksumRetries = 3

/** Attempts while the note of a file is still unknown to the server (404) before the file is given up. */
export const maxMissingNoteAttempts = 8

/**
 * Delay before looking again at files whose note is still in the sync queue,
 * after `waits` looks: short for a note just written, never longer than the
 * sync's own period, so that they leave soon after their note.
 */
export function waitingNoteDelay(waits: number): number {
  return Math.min(backoffDelay(waits), syncTimings.intervalMs)
}

/** An image the server refused, as the sync indicator lists it. */
export interface FailedUpload {
  id: string
  filename: string
  /** Title of its note; empty when untitled. */
  noteTitle: string
}

/** True when a Markdown text shows this attachment. */
export function citesAttachment(text: string, id: string): boolean {
  return text.includes(attachmentUrl(id))
}

/**
 * Refused images still to show: those deleted, whose note is deleted (or
 * gone), or that no text shows any more, no longer matter. The last ones stay
 * on the device (undoing the edit brings them back) and the server, which
 * never had them, cannot purge them. `notes[i]` is the local note of
 * `attachments[i]`; `otherTexts` are the other places an image may be shown.
 */
export function describeFailedUploads(
  attachments: readonly Pick<Attachment, 'id' | 'filename' | 'deleted_at'>[],
  notes: readonly (Pick<Note, 'title' | 'body' | 'deleted_at'> | undefined)[],
  otherTexts: readonly string[] = []
): FailedUpload[] {
  return attachments.flatMap(({ id, filename, deleted_at: deletedAt }, index) => {
    const note = notes[index]
    if (deletedAt !== null || !note || note.deleted_at !== null) return []
    if (![note.body, ...otherTexts].some((text) => citesAttachment(text, id))) return []
    return [{ id, filename, noteTitle: note.title }]
  })
}
