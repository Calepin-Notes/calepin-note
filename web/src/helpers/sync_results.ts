import type { SyncMutation, SyncMutationResult, SyncedEntityBase } from '@calepin/shared'
import type { BaseEntry } from '@/db/database'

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

/**
 * What can be logged about a rejected mutation: never its data (it may
 * hold note content, SPEC §9).
 */
export function rejectionSummary(payload: SyncMutation, result: RejectedResult) {
  return { entity: payload.entity, id: payload.id, op: payload.op, reason: result.reason }
}
