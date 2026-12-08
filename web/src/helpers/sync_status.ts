import type { Note, SyncEntity, SyncedEntityBase } from '@calepin/shared'
import type { ConflictEntry, SyncFailureEntry } from '@/db/database'
import type { SyncProblem } from './sync_errors'

/** States of the sync indicator (docs/sync-protocol.md "Indicateur"). */
export type SyncState = 'synced' | 'pending' | 'offline' | 'error'

const problemStates: Record<SyncProblem, SyncState> = {
  offline: 'offline',
  auth: 'error',
  account: 'error',
  server: 'error',
  local: 'error',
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

/** An entity listed as not synced, as the indicator shows it (never its content). */
export interface SyncFailureItem {
  entity: SyncEntity
  id: string
  reason: SyncFailureEntry['reason']
  /** Title or name; for a note-tag link, the name of its tag. Empty when unknown. */
  name: string
}

function nameOf(entity: SyncEntity, record: SyncedEntityBase, tagNames: ReadonlyMap<string, string>): string {
  const fields = record as unknown as Record<string, unknown>
  if (entity === 'note_tags') return tagNames.get(String(fields.tag_id)) ?? ''
  const value = fields.title ?? fields.name
  return typeof value === 'string' ? value : ''
}

/**
 * Not-synced entities still to show: those deleted locally (or gone) no
 * longer matter. `records[i]` is the local record of `entries[i]`.
 */
export function describeFailures(
  entries: readonly SyncFailureEntry[],
  records: readonly (SyncedEntityBase | undefined)[],
  tagNames: ReadonlyMap<string, string>
): SyncFailureItem[] {
  return entries.flatMap((entry, index) => {
    const record = records[index]
    if (!record || record.deleted_at !== null) return []
    return [
      {
        entity: entry.entity,
        id: entry.id,
        reason: entry.reason,
        name: nameOf(entry.entity, record, tagNames),
      },
    ]
  })
}

/** Indicator states announced to screen readers: only the troubles. */
export function isAnnouncedState(state: SyncState): boolean {
  return state === 'offline' || state === 'error'
}
