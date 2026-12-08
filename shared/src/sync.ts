/**
 * Sync protocol message shapes (SPEC §6, docs/sync-protocol.md), shared by
 * the server and the web client.
 */
import type { IsoDateTime, Note, Uuid } from './entities.js'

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
/**
 * Largest push body, in bytes of serialized JSON (UTF-8). Clients split
 * their batches below it; the server accepts somewhat more on
 * `POST /api/sync/push` only, every other JSON route staying at 1 MB.
 */
export const maxPushBytes = 16 * 1024 * 1024

/**
 * Request header carrying the id of the user the client's local data
 * belongs to, sent on every sync and revision request. When it is missing
 * or differs from the session's user (another tab signed in as someone
 * else), the server answers 409 `E_SESSION_USER_MISMATCH` and does
 * nothing.
 */
export const expectedUserHeader = 'X-Expected-User'

/** Error codes of the sync and revision APIs (`{ message, code }` bodies). */
export const syncErrorCodes = {
  /** HTTP 409: `expectedUserHeader` missing or not the session's user. */
  sessionUserMismatch: 'E_SESSION_USER_MISMATCH',
} as const
export type SyncErrorCode = (typeof syncErrorCodes)[keyof typeof syncErrorCodes]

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
      /**
       * - `duplicate`: the existing live entity the mutation collides with
       *   (the tag with the same name, or the same note-tag link);
       * - `invalid`: the current server version of the entity when it
       *   already exists for this user, so that the client can write it
       *   back; absent for a refused creation;
       * - `not_found`: never present.
       */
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

/**
 * One entry of a note's history, without its body
 * (`GET /api/notes/:id/revisions`).
 */
export interface NoteRevisionSummary {
  id: Uuid
  note_id: Uuid
  revision: number
  title: string
  /** `user`, or the name of the MCP token that wrote it. */
  author: string
  created_at: IsoDateTime
  /** Length of the body in characters (Unicode code points). */
  body_length: number
}

/**
 * One full entry of a note's history
 * (`GET /api/notes/:id/revisions/:revisionId`).
 */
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
  revisions: NoteRevisionSummary[]
}

export interface NoteRevisionResponse {
  revision: NoteRevision
}

/** Answer of `POST /api/notes/:id/revisions/:revisionId/restore`. */
export interface NoteRestoreResponse {
  note: Note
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
