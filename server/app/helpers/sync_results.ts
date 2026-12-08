import type { SyncMutationResult, SyncRejectionReason, Uuid } from '@calepin/shared'

/**
 * Builders of the per-mutation answers of a push (SPEC §6).
 */
export function acceptedResult(
  mutationId: Uuid,
  row: { revision: number; syncSeq: number }
): SyncMutationResult {
  return {
    mutation_id: mutationId,
    status: 'accepted',
    revision: row.revision,
    sync_seq: row.syncSeq,
  }
}

export function conflictResult(
  mutationId: Uuid,
  server: Record<string, unknown>
): SyncMutationResult {
  return { mutation_id: mutationId, status: 'conflict', server }
}

/**
 * `server` is only sent for `duplicate`, with the entity the mutation
 * collides with; never for `not_found`, which must not reveal anything.
 */
export function rejectedResult(
  mutationId: Uuid,
  reason: SyncRejectionReason,
  server?: Record<string, unknown>
): SyncMutationResult {
  return server
    ? { mutation_id: mutationId, status: 'rejected', reason, server }
    : { mutation_id: mutationId, status: 'rejected', reason }
}
