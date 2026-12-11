import { isPublicSlug, type SharedNote } from '@calepin/shared'
import { ApiError } from '@/api/errors'

/** A link that still opens the note: neither revoked nor deleted. */
export function isActiveShare(share: SharedNote): boolean {
  return share.revoked_at === null && share.deleted_at === null
}

/**
 * The active link of each shared note, by note id. A note has at most one
 * on the server; should two reach the device, the newest wins.
 */
export function activeSharesByNote(shares: readonly SharedNote[]): Map<string, SharedNote> {
  const newestLast = shares.filter(isActiveShare).toSorted((a, b) => a.created_at.localeCompare(b.created_at))
  return new Map(newestLast.map((share) => [share.note_id, share]))
}

/** The stored link as it is once revoked at `now` (until the pull brings the server's row). */
export function revokedShare(share: SharedNote, now: string): SharedNote {
  return { ...share, revoked_at: now, updated_at: now }
}

/** A note that may get a public link: stored, and not in the trash. */
export function canShareNote(
  note: { trashed_at: string | null; deleted_at: string | null } | null | undefined
): boolean {
  return Boolean(note) && note?.trashed_at === null && note.deleted_at === null
}

/**
 * Why a link could not be created or revoked. Both are online-only requests,
 * never queued: `offline` when the server cannot be reached (or the note's
 * last edits could not be pushed first), `failed` when it answered an error.
 */
export type ShareProblem = 'offline' | 'failed'

/** Thrown when the note could not be brought to the server before sharing it. */
export class ShareUnavailableError extends Error {
  constructor(readonly problem: ShareProblem) {
    super(`Sharing is unavailable: ${problem}`)
  }
}

export function shareProblemOf(error: unknown): ShareProblem {
  if (error instanceof ShareUnavailableError) return error.problem
  return error instanceof ApiError && !error.isNetworkError ? 'failed' : 'offline'
}

/** What the public page shows instead of the note. */
export type PublicNoteProblem = 'notFound' | 'network'

/**
 * A 404 (unknown or revoked link, trashed note) is the friendly "no longer
 * shared" page; anything else can be tried again.
 */
export function publicNoteProblemOf(error: unknown): PublicNoteProblem {
  return error instanceof ApiError && error.status === 404 ? 'notFound' : 'network'
}

/** The slug of the public page's route, or null when it cannot be one. */
export function slugFromRoute(param: unknown): string | null {
  return isPublicSlug(param) ? param : null
}
