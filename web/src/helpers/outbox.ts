import type { SyncEntity, SyncMutation, SyncedEntityBase } from '@calepin/shared'

/**
 * Builds the outbox entry of a local write. `base_revision` is the last
 * server revision known for the entity (0 for a new one).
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
    data: { ...record } as Record<string, unknown>,
  }
}
