import type { SyncEntity, SyncMutation, SyncedEntityBase } from '@calepin/shared'
import type { TaskLogEntry } from './task_log'

/** Unfrozen outbox entry of a local write (see `OutboxEntry` in db/database). */
export interface NewOutboxEntry {
  entity: SyncEntity
  id: string
  mutation_id: string
  /** Notes only: the tasks this write checked. */
  task_log?: TaskLogEntry[]
}

/** Fields always set by the server, never sent in a mutation (SPEC §5). */
const serverOwnedFields = ['id', 'user_id', 'revision', 'sync_seq'] as const

/**
 * Fields added after the first release that are set once, when the entity
 * is created, and never change: sent only in the creation mutation, and
 * only when not null. A server older than the client (a desktop app ahead
 * of its server) refuses unknown keys; leaving them out of every update
 * keeps an edit of such an entity from being refused (and the server's
 * version written back over it), and a field left out keeps its stored
 * value on the server.
 */
const setOnCreation: ReadonlySet<string> = new Set(['catalog_key'])

export function outboxEntry(entity: SyncEntity, id: string, mutationId: string): NewOutboxEntry {
  return { entity, id, mutation_id: mutationId }
}

/** Key of an entity across tables (`notes:<id>`). */
export function entityKey(entity: SyncEntity, id: string): string {
  return `${entity}:${id}`
}

/**
 * Data of a mutation: the business fields plus `created_at`, `updated_at`
 * and `deleted_at`; identity and sync fields are the server's. A record
 * without a server revision yet is a creation.
 */
export function mutationData(record: SyncedEntityBase): Record<string, unknown> {
  const owned = new Set<string>(serverOwnedFields)
  const creating = !record.revision
  const sent = ([key, value]: [string, unknown]) =>
    !owned.has(key) && !(setOnCreation.has(key) && (value === null || !creating))
  return Object.fromEntries(Object.entries(record).filter(sent))
}

/**
 * Mutation pushing the current state of a record. `base_revision` is the
 * last server revision known for it (0 for a new entity).
 */
export function buildMutation(
  entity: SyncEntity,
  record: SyncedEntityBase,
  mutationId: string
): SyncMutation {
  return {
    mutation_id: mutationId,
    entity,
    op: record.deleted_at ? 'delete' : 'upsert',
    id: record.id,
    base_revision: record.revision,
    data: mutationData(record),
  }
}

/**
 * Dexie v1 → v2 upgrade of an outbox entry: v1 entries carried a full
 * mutation that was never sent, so only the reference to the entity is
 * kept; the engine rebuilds the mutation from the current record.
 */
export function toOutboxEntryV2(entry: Record<string, unknown>): Record<string, unknown> {
  const { seq, entity, id, mutation_id } = entry
  return { seq, entity, id, mutation_id }
}
