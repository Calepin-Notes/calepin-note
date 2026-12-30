import type {
  AssistantPrompt,
  Note,
  NoteStatus,
  NoteTag,
  Notebook,
  SyncedEntityBase,
  Tag,
  Template,
} from '@calepin/shared'
import type { PastelToken } from '@calepin/shared/brand'
import { cleanNotebookName, limitNoteText } from './field_limits'
import { cleanTagName } from './tags'

export interface EntityContext {
  userId: string
  id: string
  now: string
}

/**
 * Common fields of a freshly created local entity: revision 0 and sync_seq 0
 * mean "never accepted by the server".
 */
export function baseFields({ userId, id, now }: EntityContext): SyncedEntityBase {
  return { id, user_id: userId, revision: 0, sync_seq: 0, created_at: now, updated_at: now, deleted_at: null }
}

export interface NewNotebookInput {
  name: string
  parentId: string | null
  position: number
  icon?: string | null
  isDefault?: boolean
}

export function buildNotebook(context: EntityContext, input: NewNotebookInput): Notebook {
  return {
    ...baseFields(context),
    name: cleanNotebookName(input.name),
    parent_id: input.parentId,
    position: input.position,
    icon: input.icon ?? null,
    is_default: input.isDefault ?? false,
  }
}

export interface NewNoteInput {
  notebookId: string
  title?: string
  body?: string
  status?: NoteStatus
}

export function buildNote(context: EntityContext, input: NewNoteInput): Note {
  return {
    ...baseFields(context),
    ...limitNoteText({ title: input.title ?? '', body: input.body ?? '' }),
    status: input.status ?? 'none',
    pinned: false,
    notebook_id: input.notebookId,
    trashed_at: null,
    agent_unread: false,
  }
}

export function buildTag(context: EntityContext, name: string, color: PastelToken): Tag {
  return { ...baseFields(context), name: cleanTagName(name), color }
}

export function buildNoteTag(context: EntityContext, noteId: string, tagId: string): NoteTag {
  return { ...baseFields(context), note_id: noteId, tag_id: tagId }
}

export function buildTemplate(
  context: EntityContext,
  input: { title: string; body?: string; catalogKey?: string | null }
): Template {
  return {
    ...baseFields(context),
    ...limitNoteText({ title: input.title.trim(), body: input.body ?? '' }),
    catalog_key: input.catalogKey ?? null,
  }
}

export function buildAssistantPrompt(
  context: EntityContext,
  { name, instruction }: Pick<AssistantPrompt, 'name' | 'instruction'>
): AssistantPrompt {
  return { ...baseFields(context), name, instruction }
}

/**
 * Applies a local change: bumps `updated_at`, keeps identity and sync fields.
 */
export function touch<T extends SyncedEntityBase>(entity: T, changes: Partial<T>, now: string): T {
  return { ...entity, ...changes, id: entity.id, user_id: entity.user_id, updated_at: now }
}
