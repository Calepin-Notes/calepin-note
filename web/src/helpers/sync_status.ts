import type { Note } from '@calepin/shared'
import type { ConflictEntry } from '@/db/database'
import type { SyncProblem } from './sync_errors'

/** States of the sync indicator (docs/sync-protocol.md "Indicateur"). */
export type SyncState = 'synced' | 'pending' | 'offline' | 'error'

const problemStates: Record<SyncProblem, SyncState> = {
  offline: 'offline',
  auth: 'error',
  server: 'error',
}

/** Indicator state from the last cycle problem and the pending writes. */
export function syncStateOf(problem: SyncProblem | null, pendingCount: number): SyncState {
  if (problem) return problemStates[problem]
  return pendingCount > 0 ? 'pending' : 'synced'
}

/**
 * Conflicts still to show: deleting (or trashing) the copy resolves its
 * conflict, like « Marquer comme résolu ». `copies[i]` is the copy note of
 * `entries[i]` (undefined if missing).
 */
export function unresolvedConflicts(
  entries: readonly ConflictEntry[],
  copies: readonly (Note | undefined)[]
): ConflictEntry[] {
  return entries.filter((_, index) => {
    const copy = copies[index]
    return copy !== undefined && copy.deleted_at === null && copy.trashed_at === null
  })
}
