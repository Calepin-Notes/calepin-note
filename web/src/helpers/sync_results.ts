import type { SyncMutation, SyncMutationResult, SyncedEntityBase } from '@calepin/shared'
import type { BaseEntry } from '@/db/database'
import { entityKey } from './outbox'
import { referencedKeys } from './sync_batch'

export type AcceptedResult = Extract<SyncMutationResult, { status: 'accepted' }>
export type ConflictResult = Extract<SyncMutationResult, { status: 'conflict' }>
export type RejectedResult = Extract<SyncMutationResult, { status: 'rejected' }>

/**
 * Local record after its push was accepted: only `revision` and
 * `sync_seq` change, a local edit made meanwhile is kept.
 */
export function acceptedRecord<T extends SyncedEntityBase>(record: T, result: AcceptedResult): T {
  return { ...record, revision: result.revision, sync_seq: result.sync_seq }
}

/** The accepted payload becomes the base of later merges. */
export function acceptedBase(payload: SyncMutation, result: AcceptedResult): BaseEntry {
  return {
    entity: payload.entity,
    id: payload.id,
    record: {
      ...payload.data,
      id: payload.id,
      revision: result.revision,
      sync_seq: result.sync_seq,
    },
  }
}

/** Server version stored as a base. */
export function serverBase(entity: BaseEntry['entity'], record: Record<string, unknown>): BaseEntry {
  return { entity, id: String(record.id), record }
}

/** What a refused mutation leaves in the logs: ids and reason, never content. */
export interface RejectionLog {
  entity: SyncMutation['entity']
  id: string
  op: SyncMutation['op']
  /** Server reason, or `request` when the request itself was refused. */
  reason: RejectedResult['reason'] | 'request'
}

/**
 * What can be logged about a rejected mutation: never its data (it may
 * hold note content, SPEC §9).
 */
export function rejectionSummary(payload: SyncMutation, result: RejectedResult): RejectionLog {
  return { entity: payload.entity, id: payload.id, op: payload.op, reason: result.reason }
}

/**
 * What to do with a rejected mutation (docs/sync-protocol.md "Résultats de
 * poussée"):
 * - `merge_tag`: a new tag named like a live server tag is merged into it;
 * - `adopt_link`: a new note-tag link duplicating a live server link is
 *   replaced by it;
 * - `defer`: sent again later, unchanged: the entity it collides with has a
 *   pending local deletion or (tags) rename, or it references an entity deferred in the same
 *   push;
 * - `restore_server`: the server version (`server` of an `invalid`) replaces
 *   the local one, which the server will never accept;
 * - `mark_failed`: no server version to fall back on (a refused creation):
 *   kept locally and listed as not synced.
 */
export type RejectionAction = 'merge_tag' | 'adopt_link' | 'defer' | 'restore_server' | 'mark_failed'

export interface RejectionInput {
  payload: SyncMutation
  result: RejectedResult
  /** Entity keys deferred earlier in the same push. */
  deferred: ReadonlySet<string>
  /** The entity of a `duplicate` result is about to give up its name or pair (pending local deletion or rename). */
  duplicateIsBeingFreed: boolean
}

function isCreation(payload: SyncMutation): boolean {
  return payload.base_revision === 0 || payload.base_revision === null
}

const duplicateActions: Partial<Record<SyncMutation['entity'], RejectionAction>> = {
  tags: 'merge_tag',
  note_tags: 'adopt_link',
}

export function rejectionAction({
  payload,
  result,
  deferred,
  duplicateIsBeingFreed,
}: RejectionInput): RejectionAction {
  const duplicateAction = duplicateActions[payload.entity]
  const isMergeableDuplicate =
    result.reason === 'duplicate' && result.server !== undefined && isCreation(payload) && duplicateAction
  if (result.reason === 'duplicate' && payload.entity === 'tags' && duplicateIsBeingFreed) return 'defer'
  if (isMergeableDuplicate) return duplicateIsBeingFreed ? 'defer' : duplicateAction
  if (referencedKeys(payload.entity, payload.data).some((key) => deferred.has(key))) return 'defer'
  if (result.reason === 'invalid' && result.server !== undefined) return 'restore_server'
  return 'mark_failed'
}

/** Key of the entity a mutation writes. */
export function mutationKey(payload: Pick<SyncMutation, 'entity' | 'id'>): string {
  return entityKey(payload.entity, payload.id)
}
