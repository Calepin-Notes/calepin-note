import { diff3Merge } from 'node-diff3'
import type { IsoDateTime, Note } from '../entities.js'

/**
 * Conflict-resolution helpers for the sync engine (SPEC §6 "Règles de conflit",
 * docs/sync-protocol.md "Résultats de poussée"). Pure functions, no I/O.
 */

export interface LineMergeResult {
  merged: string
  clean: boolean
}

export interface NoteMergeResult {
  note: Note
  clean: boolean
}

export interface FieldMergeResult<T> {
  value: T
  clean: boolean
}

/** Converts CRLF and lone CR line endings to LF. */
export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n?/g, '\n')
}

/** Line ending used by `text`: CRLF as soon as one CRLF is present, LF otherwise. */
export function detectLineEnding(text: string): '\r\n' | '\n' {
  return text.includes('\r\n') ? '\r\n' : '\n'
}

/**
 * Three-way line merge (diff3, GNU semantics via `node-diff3`).
 *
 * - Line endings are normalised before comparing: an end-of-line-only change is
 *   not a change. A clean result uses the server's line ending.
 * - Clean when each changed region was touched by one side only, or both sides
 *   made the identical change. Edits on adjacent lines (or insertions at the same
 *   position) form a single hunk and are a conflict, as in GNU diff3 / git.
 * - When not clean, `merged` is the server text, unchanged.
 */
export function mergeLines(base: string, local: string, server: string): LineMergeResult {
  const [o, a, b] = [base, local, server].map(normalizeLineEndings) as [string, string, string]
  if (a === b || a === o) {
    return { merged: server, clean: true }
  }
  if (b === o) {
    return { merged: withLineEnding(a, detectLineEnding(server)), clean: true }
  }
  const regions = diff3Merge(a.split('\n'), o.split('\n'), b.split('\n'))
  const clean = regions.every((region) => region.ok !== undefined)
  if (!clean) {
    return { merged: server, clean: false }
  }
  const merged = regions.flatMap((region) => region.ok ?? []).join('\n')
  return { merged: withLineEnding(merged, detectLineEnding(server)), clean: true }
}

/** Rewrites LF-normalised `text` with the given line ending. */
export function withLineEnding(text: string, eol: '\r\n' | '\n'): string {
  return eol === '\n' ? text : text.replaceAll('\n', eol)
}

/** The later of two ISO timestamps (the first one on a tie). */
export function laterTimestamp(first: IsoDateTime, second: IsoDateTime): IsoDateTime {
  return Date.parse(second) > Date.parse(first) ? second : first
}

/**
 * Merges a scalar field: one-sided change wins, identical changes agree,
 * divergent changes (or any difference without a base) are a conflict.
 */
export function mergeScalar<T>(base: T | undefined, local: T, server: T): FieldMergeResult<T> {
  if (local === server || local === base) {
    return { value: server, clean: true }
  }
  if (base !== undefined && server === base) {
    return { value: local, clean: true }
  }
  return { value: server, clean: false }
}

/** Merges a note body; without a base, only bodies equal up to line endings are clean. */
export function mergeBody(
  base: string | undefined,
  local: string,
  server: string
): FieldMergeResult<string> {
  if (base !== undefined) {
    const { merged, clean } = mergeLines(base, local, server)
    return { value: merged, clean }
  }
  const clean = normalizeLineEndings(local) === normalizeLineEndings(server)
  return { value: server, clean }
}

/** User-editable note fields, merged one by one by `mergeNote`. */
export const mergeableNoteFields = [
  'title',
  'body',
  'status',
  'pinned',
  'notebook_id',
  'trashed_at',
  'deleted_at',
  'agent_unread',
] as const satisfies readonly (keyof Note)[]
export type MergeableNoteField = (typeof mergeableNoteFields)[number]

export type NoteFieldMerger = (
  base: Note | null,
  local: Note,
  server: Note
) => FieldMergeResult<unknown>

/** Builds the merger of a scalar note field (compared with `===`). */
export function scalarFieldMerger(field: Exclude<MergeableNoteField, 'body'>): NoteFieldMerger {
  return (base, local, server) =>
    mergeScalar<unknown>(base ? base[field] : undefined, local[field], server[field])
}

/** How each user-editable note field is merged. */
export const noteFieldMergers: Record<MergeableNoteField, NoteFieldMerger> = {
  title: scalarFieldMerger('title'),
  body: (base, local, server) => mergeBody(base?.body, local.body, server.body),
  status: scalarFieldMerger('status'),
  pinned: scalarFieldMerger('pinned'),
  notebook_id: scalarFieldMerger('notebook_id'),
  trashed_at: scalarFieldMerger('trashed_at'),
  deleted_at: scalarFieldMerger('deleted_at'),
  agent_unread: scalarFieldMerger('agent_unread'),
}

/**
 * Field-by-field three-way merge of a note (SPEC §6).
 *
 * Clean result: server identity and sync fields (id, user_id, revision,
 * sync_seq, created_at), merged user fields, `updated_at` = the later of both.
 * Not clean: `note` is the server version unchanged; the caller creates the
 * conflict copy from `local`.
 *
 * Deletion versus modification is not decided here: call `resolveDeletion`
 * first, then `mergeNote` only when it returns `null`.
 */
export function mergeNote(base: Note | null, local: Note, server: Note): NoteMergeResult {
  const results = mergeableNoteFields.map(
    (field) => [field, noteFieldMergers[field](base, local, server)] as const
  )
  if (!results.every(([, result]) => result.clean)) {
    return { note: server, clean: false }
  }
  const fields = Object.fromEntries(results.map(([field, result]) => [field, result.value]))
  const note: Note = {
    ...server,
    ...fields,
    updated_at: laterTimestamp(server.updated_at, local.updated_at),
  }
  return { note, clean: true }
}

export const deletionResolutions = ['keep_server', 'restore_local'] as const
export type DeletionResolution = (typeof deletionResolutions)[number]

export interface Deletable {
  deleted_at: IsoDateTime | null
}

type DeletionKey = `${'deleted' | 'alive'}:${'deleted' | 'alive'}`

const deletionOutcomes: Record<DeletionKey, DeletionResolution | null> = {
  'deleted:alive': 'keep_server',
  'alive:deleted': 'restore_local',
  'deleted:deleted': 'keep_server',
  'alive:alive': null,
}

/**
 * "Deletion versus modification: modification wins" (SPEC §6), for any synced
 * entity in conflict (local is the rejected push, server the current version).
 *
 * - local deleted, server alive (modified) → `keep_server`;
 * - server deleted, local alive (modified) → `restore_local`: push local again
 *   with `deleted_at = null` on the server revision;
 * - both deleted → `keep_server`;
 * - neither deleted → `null`: not a deletion case, apply the entity's own rule.
 */
export function resolveDeletion(local: Deletable, server: Deletable): DeletionResolution | null {
  const state = (entity: Deletable) => (entity.deleted_at === null ? 'alive' : 'deleted')
  return deletionOutcomes[`${state(local)}:${state(server)}`]
}
