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
 * `server` is sent for `duplicate`, with the entity the mutation collides
 * with, and for `invalid`, with the current version of an entity the user
 * already has; never for `not_found`, which must not reveal anything.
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

/**
 * Whether a result is an `invalid` rejection still missing the current
 * server version (to add when the entity exists for the user, so that the
 * client can write it back instead of diverging).
 */
export function needsServerVersion(result: SyncMutationResult): boolean {
  return result.status === 'rejected' && result.reason === 'invalid' && !result.server
}
