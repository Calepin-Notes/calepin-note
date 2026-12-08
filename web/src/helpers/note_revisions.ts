import { noteErrorCodes, userRevisionAuthor, type NoteRevision } from '@calepin/shared'
import { ApiError } from '@/api/errors'

/** Why the history cannot be shown. */
export type HistoryProblem = 'offline' | 'notOnServer' | 'error'

/**
 * Problem of a failed history request: no network, a note the server does
 * not know yet (never synced), or anything else.
 */
export function historyProblemOf(error: unknown): HistoryProblem {
  if (!(error instanceof ApiError)) return 'error'
  if (error.isNetworkError) return 'offline'
  return error.code === noteErrorCodes.noteNotFound ? 'notOnServer' : 'error'
}

/** A revision written from the apps (not by an MCP token). */
export function isOwnRevision(revision: Pick<NoteRevision, 'author'>): boolean {
  return revision.author === userRevisionAuthor
}

interface NoteContent {
  title: string
  body: string
}

/** Whether a revision holds exactly the current title and body. */
export function matchesNote(revision: NoteContent, note: NoteContent): boolean {
  return revision.title === note.title && revision.body === note.body
}

/**
 * Revision selected when the history opens: the newest one that differs
 * from the note (the newest is usually the note itself), else the newest.
 */
export function defaultRevisionId(revisions: readonly NoteRevision[], note: NoteContent): string | null {
  return (revisions.find((revision) => !matchesNote(revision, note)) ?? revisions[0])?.id ?? null
}

/**
 * Revision to restore to undo a restore: the newest one before it, which
 * holds the note as it was (null when there is none, or it is the target).
 */
export function undoTargetOf(revisions: readonly NoteRevision[], restoredId: string): string | null {
  const latest = revisions[0]
  return latest && latest.id !== restoredId ? latest.id : null
}
