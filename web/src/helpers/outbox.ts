import type { SyncEntity, SyncMutation, SyncedEntityBase } from '@calepin/shared'

/** Unfrozen outbox entry of a local write (see `OutboxEntry` in db/database). */
export interface NewOutboxEntry {
  entity: SyncEntity
  id: string
  mutation_id: string
}

/** Fields always set by the server, never sent in a mutation (SPEC §5). */
const serverOwnedFields = ['id', 'user_id', 'revision', 'sync_seq'] as const

/**
 * Fields added after the first release, left out of a mutation while they
 * are null: a server older than the client (a rolling deploy, a desktop app
 * ahead of its server) refuses unknown keys, and leaving out a field keeps
 * its stored value. They are never cleared once set.
 */
const omittedWhenNull: ReadonlySet<string> = new Set(['catalog_key'])

export function outboxEntry(entity: SyncEntity, id: string, mutationId: string): NewOutboxEntry {
  return { entity, id, mutation_id: mutationId }
}

/** Key of an entity across tables (`notes:<id>`). */
export function entityKey(entity: SyncEntity, id: string): string {
  return `${entity}:${id}`
}

/**
 * Data of a mutation: the business fields plus `created_at`, `updated_at`
 * and `deleted_at`; identity and sync fields are the server's.
 */
export function mutationData(record: SyncedEntityBase): Record<string, unknown> {
  const owned = new Set<string>(serverOwnedFields)
  return Object.fromEntries(
    Object.entries(record).filter(
      ([key, value]) => !owned.has(key) && !(value === null && omittedWhenNull.has(key))
    )
  )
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
