/**
 * Sync protocol message shapes (SPEC §6, docs/sync-protocol.md), shared by
 * the server and the web client.
 */
import type { IsoDateTime, Uuid } from './entities.js'

export const syncEntities = ['notebooks', 'notes', 'tags', 'note_tags', 'templates'] as const
export type SyncEntity = (typeof syncEntities)[number]

export function isSyncEntity(value: unknown): value is SyncEntity {
  return typeof value === 'string' && (syncEntities as readonly string[]).includes(value)
}

/** Most mutations accepted by one push. */
export const maxPushMutations = 100
/** Default and largest page size of a pull. */
export const defaultPullLimit = 500
export const maxPullLimit = 1000

export const syncOps = ['upsert', 'delete'] as const
export type SyncOp = (typeof syncOps)[number]

export interface SyncMutation<TData = Record<string, unknown>> {
  mutation_id: Uuid
  entity: SyncEntity
  op: SyncOp
  id: Uuid
  /** Server revision the change was made on; 0 or null for a new entity. */
  base_revision: number | null
  data: TData
}

export interface SyncPushRequest {
  mutations: SyncMutation[]
}

export const syncRejectionReasons = ['not_found', 'invalid', 'duplicate'] as const
export type SyncRejectionReason = (typeof syncRejectionReasons)[number]

export type SyncMutationResult =
  | { mutation_id: Uuid; status: 'accepted'; revision: number; sync_seq: number }
  | { mutation_id: Uuid; status: 'conflict'; server: Record<string, unknown> }
  | {
      mutation_id: Uuid
      status: 'rejected'
      reason: SyncRejectionReason
      /** For `duplicate`: the existing entity the mutation collides with. */
      server?: Record<string, unknown>
    }

export interface SyncPushResponse {
  results: SyncMutationResult[]
}

export interface SyncChange {
  entity: SyncEntity
  data: Record<string, unknown>
}

export interface SyncPullResponse {
  changes: SyncChange[]
  next_seq: number
  has_more: boolean
}

/** One entry of a note's history (`GET /api/notes/:id/revisions`). */
export interface NoteRevision {
  id: Uuid
  note_id: Uuid
  revision: number
  title: string
  body: string
  /** `user`, or the name of the MCP token that wrote it. */
  author: string
  created_at: IsoDateTime
}

export interface NoteRevisionsResponse {
  revisions: NoteRevision[]
}

/** Most revisions kept per note. */
export const maxNoteRevisions = 50

/** Author of a revision written from the apps (MCP writes use the token name). */
export const userRevisionAuthor = 'user'

/** Error codes of the notes API (`{ message, code }` bodies, HTTP 404). */
export const noteErrorCodes = {
  noteNotFound: 'E_NOTE_NOT_FOUND',
  revisionNotFound: 'E_NOTE_REVISION_NOT_FOUND',
} as const
export type NoteErrorCode = (typeof noteErrorCodes)[keyof typeof noteErrorCodes]
