import type { PulledEntity, PullOnlyEntity, SyncEntity } from '@calepin/shared'
import type { PulledModel, PulledRow, SyncedEntityDefinition } from '#types/sync'
import AgentActivity from '#models/agent_activity'
import AgentActivityTransformer from '#transformers/agent_activity_transformer'
import AssistantPrompt from '#models/assistant_prompt'
import AssistantPromptTransformer from '#transformers/assistant_prompt_transformer'
import Attachment from '#models/attachment'
import AttachmentTransformer from '#transformers/attachment_transformer'
import Notebook from '#models/notebook'
import Note from '#models/note'
import Tag from '#models/tag'
import NoteTag from '#models/note_tag'
import SharedNote from '#models/shared_note'
import SharedNoteTransformer from '#transformers/shared_note_transformer'
import Template from '#models/template'
import NotebookTransformer from '#transformers/notebook_transformer'
import NoteTransformer from '#transformers/note_transformer'
import TagTransformer from '#transformers/tag_transformer'
import NoteTagTransformer from '#transformers/note_tag_transformer'
import TemplateTransformer from '#transformers/template_transformer'
import {
  assistantPromptDataValidator,
  noteDataValidator,
  noteTagDataValidator,
  notebookDataValidator,
  tagDataValidator,
  templateDataValidator,
} from '#validators/sync_entities'

/**
 * Registry of the synced entities (docs/sync-protocol.md): model, wire
 * shape, payload validator, references and uniqueness rule of each.
 */
export const syncedEntities: Record<SyncEntity, SyncedEntityDefinition> = {
  notebooks: {
    model: Notebook,
    fields: ['name', 'parent_id', 'position', 'icon', 'is_default'],
    nullable: ['parent_id', 'icon'],
    requiredOnCreate: ['name'],
    references: [{ field: 'parent_id', entity: 'notebooks' }],
    unique: null,
    validate: (data) => notebookDataValidator.validate(data),
    toWire: (row) => new NotebookTransformer(row as Notebook).toObject(),
  },
  notes: {
    model: Note,
    fields: ['title', 'body', 'status', 'pinned', 'notebook_id', 'trashed_at', 'agent_unread'],
    nullable: ['trashed_at'],
    requiredOnCreate: ['notebook_id'],
    references: [{ field: 'notebook_id', entity: 'notebooks' }],
    unique: null,
    validate: (data) => noteDataValidator.validate(data),
    toWire: (row) => new NoteTransformer(row as Note).toObject(),
  },
  tags: {
    model: Tag,
    fields: ['name', 'color'],
    nullable: [],
    requiredOnCreate: ['name', 'color'],
    references: [],
    unique: 'tagName',
    validate: (data) => tagDataValidator.validate(data),
    toWire: (row) => new TagTransformer(row as Tag).toObject(),
  },
  note_tags: {
    model: NoteTag,
    fields: ['note_id', 'tag_id'],
    nullable: [],
    requiredOnCreate: ['note_id', 'tag_id'],
    references: [
      { field: 'note_id', entity: 'notes' },
      { field: 'tag_id', entity: 'tags' },
    ],
    unique: 'noteTagPair',
    validate: (data) => noteTagDataValidator.validate(data),
    toWire: (row) => new NoteTagTransformer(row as NoteTag).toObject(),
  },
  templates: {
    model: Template,
    fields: ['title', 'body', 'catalog_key'],
    nullable: ['catalog_key'],
    requiredOnCreate: [],
    references: [],
    unique: null,
    validate: (data) => templateDataValidator.validate(data),
    toWire: (row) => new TemplateTransformer(row as Template).toObject(),
  },
  assistant_prompts: {
    model: AssistantPrompt,
    fields: ['name', 'instruction'],
    nullable: [],
    requiredOnCreate: ['name', 'instruction'],
    references: [],
    unique: null,
    validate: (data) => assistantPromptDataValidator.validate(data),
    toWire: (row) => new AssistantPromptTransformer(row as AssistantPrompt).toObject(),
  },
}

/**
 * Entities written by the server only: pulled like the others, never
 * accepted by a push (SPEC §5).
 */
const pullOnlyEntities: Record<
  PullOnlyEntity,
  { model: PulledModel; toWire(row: PulledRow): object }
> = {
  agent_activity: {
    model: AgentActivity,
    toWire: (row) => new AgentActivityTransformer(row as AgentActivity).toObject(),
  },
  attachments: {
    model: Attachment,
    toWire: (row) => new AttachmentTransformer(row as Attachment).toObject(),
  },
  shared_notes: {
    model: SharedNote,
    toWire: (row) => new SharedNoteTransformer(row as SharedNote).toObject(),
  },
}

function isPullOnly(entity: PulledEntity): entity is PullOnlyEntity {
  return Object.hasOwn(pullOnlyEntities, entity)
}

/** Model a pull reads for an entity. */
export function pulledModel(entity: PulledEntity): PulledModel {
  return isPullOnly(entity) ? pullOnlyEntities[entity].model : syncedEntities[entity].model
}

/** Wire shape of a pulled row. */
export function toPulledWire(entity: PulledEntity, row: PulledRow): object {
  return isPullOnly(entity)
    ? pullOnlyEntities[entity].toWire(row)
    : syncedEntities[entity].toWire(row as Parameters<SyncedEntityDefinition['toWire']>[0])
}
