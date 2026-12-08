import {
  mergeNote,
  mergeableNoteFields,
  resolveDeletion,
  type Note,
  type NoteTag,
  type SyncEntity,
  type SyncedEntityBase,
} from '@calepin/shared'
import type { ConflictEntry } from '@/db/database'
import { buildNote, buildNoteTag } from './entities'

/**
 * Conflict resolution of a push (docs/sync-protocol.md "Résultats de
 * poussée", SPEC §6). Pure: the engine stores the plan.
 */
export interface ConflictInput {
  entity: SyncEntity
  /** Current local record (it includes edits made after the push). */
  local: SyncedEntityBase
  /** Current server version, from the conflict result. */
  server: SyncedEntityBase
  /** Last server version known locally, null when unknown. */
  base: Record<string, unknown> | null
  /** Live tag links of the local note (copied with a conflict copy). */
  localLinks: readonly NoteTag[]
  now: string
  newId: () => string
  /** Localized title of a conflict copy, from the local title. */
  copyTitle: (title: string) => string
}

export interface ConflictCopy {
  note: Note
  links: NoteTag[]
  conflict: ConflictEntry
}

export interface ConflictPlan {
  /** Record stored locally, without outbox entry. Its base is the server version. */
  record: SyncedEntityBase
  /** Queue `record` again: it is pushed on the server revision. */
  repush: boolean
  /** The local version kept as a new note, when the merge failed. */
  copy: ConflictCopy | null
}

function onServerRevision(local: SyncedEntityBase, server: SyncedEntityBase): SyncedEntityBase {
  return { ...local, revision: server.revision, sync_seq: server.sync_seq }
}

/** True when both notes have the same user fields. */
export function sameNoteContent(a: Note, b: Note): boolean {
  return mergeableNoteFields.every((field) => a[field] === b[field])
}

/** The local version of a note as a new note, with its tags (SPEC §6). */
export function buildConflictCopy(input: ConflictInput & { local: Note }): ConflictCopy {
  const { local, now, newId } = input
  const context = { userId: local.user_id, id: newId(), now }
  const note: Note = {
    ...buildNote(context, { notebookId: local.notebook_id, body: local.body, status: local.status }),
    title: input.copyTitle(local.title),
    pinned: local.pinned,
    trashed_at: local.trashed_at,
  }
  const links = input.localLinks.map((link) =>
    buildNoteTag({ userId: local.user_id, id: newId(), now }, note.id, link.tag_id)
  )
  const conflict: ConflictEntry = {
    id: newId(),
    entity: 'notes',
    entity_id: local.id,
    copy_id: note.id,
    created_at: now,
  }
  return { note, links, conflict }
}

function planNoteMerge(input: ConflictInput): ConflictPlan {
  const [local, server] = [input.local as Note, input.server as Note]
  const merged = mergeNote(input.base as Note | null, local, server)
  if (merged.clean) {
    return { record: merged.note, repush: !sameNoteContent(merged.note, server), copy: null }
  }
  return { record: server, repush: false, copy: buildConflictCopy({ ...input, local }) }
}

/**
 * Plans the resolution of a conflict:
 * - deletion versus modification: the modification wins (`resolveDeletion`);
 * - notes: three-way merge, or a conflict copy of the local version;
 * - other entities: last write wins, the local version is pushed again.
 */
export function planConflict(input: ConflictInput): ConflictPlan {
  const { local, server } = input
  const deletion = resolveDeletion(local, server)
  if (deletion === 'keep_server') {
    return { record: server, repush: false, copy: null }
  }
  if (deletion === 'restore_local') {
    return { record: { ...onServerRevision(local, server), deleted_at: null }, repush: true, copy: null }
  }
  if (input.entity === 'notes') {
    return planNoteMerge(input)
  }
  return { record: onServerRevision(local, server), repush: true, copy: null }
}
