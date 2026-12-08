/**
 * Sync protocol message shapes (SPEC §6). Declared now so that both sides
 * share one contract; the protocol itself is implemented in phase 4.
 */
import type { Uuid } from './entities.js'

export const syncEntities = ['notebooks', 'notes', 'tags', 'note_tags', 'templates'] as const
export type SyncEntity = (typeof syncEntities)[number]

export interface SyncMutation<TData = Record<string, unknown>> {
  mutation_id: Uuid
  entity: SyncEntity
  op: 'upsert' | 'delete'
  id: Uuid
  base_revision: number | null
  data: TData
}

export interface SyncPushRequest {
  mutations: SyncMutation[]
}

export type SyncMutationResult =
  | { mutation_id: Uuid; status: 'accepted'; revision: number; sync_seq: number }
  | { mutation_id: Uuid; status: 'conflict'; server: Record<string, unknown> }

export interface SyncPushResponse {
  results: SyncMutationResult[]
}

export interface SyncPullResponse {
  changes: Array<{ entity: SyncEntity; data: Record<string, unknown> }>
  next_seq: number
  has_more: boolean
}
