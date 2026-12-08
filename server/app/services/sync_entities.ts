import type { SyncEntity } from '@calepin/shared'
import type { SyncedEntityDefinition } from '#types/sync'
import Notebook from '#models/notebook'
import Note from '#models/note'
import Tag from '#models/tag'
import NoteTag from '#models/note_tag'
import Template from '#models/template'
import NotebookTransformer from '#transformers/notebook_transformer'
import NoteTransformer from '#transformers/note_transformer'
import TagTransformer from '#transformers/tag_transformer'
import NoteTagTransformer from '#transformers/note_tag_transformer'
import TemplateTransformer from '#transformers/template_transformer'
import {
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
    fields: ['title', 'body'],
    nullable: [],
    requiredOnCreate: [],
    references: [],
    unique: null,
    validate: (data) => templateDataValidator.validate(data),
    toWire: (row) => new TemplateTransformer(row as Template).toObject(),
  },
}
