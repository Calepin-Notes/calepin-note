import {
  noteErrorCodes,
  userRevisionAuthor,
  type NoteRevision,
  type NoteRevisionSummary,
} from '@calepin/shared'
import { ApiError } from '@/api/errors'
import type { SyncProblem } from './sync_errors'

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

/**
 * A revision written from the apps, not by an MCP token: told by the
 * author kind, so a token named « user » is still an agent (#12). A
 * revision without author kind (cached, or from an older server) falls
 * back to the author name.
 */
export function isOwnRevision(
  revision: Pick<NoteRevisionSummary, 'author'> & Partial<Pick<NoteRevisionSummary, 'author_kind'>>
): boolean {
  if (revision.author_kind === undefined) return revision.author === userRevisionAuthor
  return revision.author_kind === 'user'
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
 * Whether a revision summary (no body) looks like the note: same title and
 * same body length in code points (as the server counts it).
 */
export function summaryMatchesNote(
  summary: Pick<NoteRevisionSummary, 'title' | 'body_length'>,
  note: NoteContent
): boolean {
  return summary.title === note.title && summary.body_length === [...note.body].length
}

/** Most revision bodies fetched to find the default selection. */
export const maxDefaultFetches = 5

/**
 * Revision selected when the history opens: the newest one whose content
 * differs from the note (the newest is usually the note itself), else the
 * newest. A summary with another title or length differs for sure; one
 * that looks the same is compared by its actual body, fetched (at most
 * `maxDefaultFetches` of them). A body that cannot be fetched counts as
 * different: that revision is selected, and its diff shows the error.
 */
export async function pickDefaultRevision(
  revisions: readonly NoteRevisionSummary[],
  note: NoteContent,
  fetchRevision: (id: string) => Promise<NoteRevision>
): Promise<string | null> {
  let fetched = 0
  for (const summary of revisions) {
    if (!summaryMatchesNote(summary, note)) return summary.id
    if (fetched >= maxDefaultFetches) break
    fetched += 1
    const differs = await fetchRevision(summary.id).then(
      (full) => !matchesNote(full, note),
      () => true
    )
    if (differs) return summary.id
  }
  return revisions[0]?.id ?? null
}

/**
 * Revision to restore to undo a restore: the newest one before it, which
 * holds the note as it was (null when there is none, or it is the target).
 */
export function undoTargetOf(
  revisions: readonly Pick<NoteRevisionSummary, 'id'>[],
  restoredId: string
): string | null {
  const latest = revisions[0]
  return latest && latest.id !== restoredId ? latest.id : null
}

/** Why a restore did not happen (each has its own message). */
export type RestoreProblem = 'busy' | 'network' | 'notFound' | 'error'

/**
 * Raised before a restore when the note's local edits are not all on the
 * server: restoring then would run over them.
 */
export class RestoreBlockedError extends Error {
  constructor(readonly problem: Extract<RestoreProblem, 'busy' | 'network'>) {
    super(`restore blocked: ${problem}`)
  }
}

/**
 * Whether a restore may run after the sync cycle started for it: only a
 * real `synced` cycle (started after the draft was saved) that left no
 * outbox entry for the note. Otherwise `network` when offline, else `busy`
 * (another tab syncing, a server error, edits made meanwhile).
 */
export function restoreBlock(
  outcome: string | null,
  problem: SyncProblem | null,
  pendingForNote: number
): RestoreBlockedError | null {
  if (outcome === 'synced' && pendingForNote === 0) return null
  return new RestoreBlockedError(problem === 'offline' ? 'network' : 'busy')
}

/** Problem of a failed restore or undo. */
export function restoreProblemOf(error: unknown): RestoreProblem {
  if (error instanceof RestoreBlockedError) return error.problem
  if (!(error instanceof ApiError)) return 'error'
  if (error.isNetworkError) return 'network'
  return error.status === 404 ? 'notFound' : 'error'
}
