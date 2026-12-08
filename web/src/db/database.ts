import Dexie, { type EntityTable } from 'dexie'
import type { Note, NoteTag, Notebook, SyncMutation, Tag, Template } from '@calepin/shared'
import { localDatabaseName } from '@/helpers/local_database'

/** Pending local write, pushed in `seq` order by the sync engine (phase 4). */
export interface OutboxEntry extends SyncMutation {
  seq?: number
}

/** Sync cursor and other small key/value state. */
export interface SyncStateEntry {
  key: string
  value: unknown
}

/** Local copy kept when the server rejected a mutation (phase 4). */
export interface ConflictEntry {
  id: string
  entity: SyncMutation['entity']
  entity_id: string
  created_at: string
}

/**
 * Local database of one user (SPEC §5). Everything the UI shows is read
 * from here, so the app works without the server.
 */
export class LocalDatabase extends Dexie {
  notebooks!: EntityTable<Notebook, 'id'>
  notes!: EntityTable<Note, 'id'>
  tags!: EntityTable<Tag, 'id'>
  note_tags!: EntityTable<NoteTag, 'id'>
  templates!: EntityTable<Template, 'id'>
  outbox!: EntityTable<OutboxEntry, 'seq'>
  sync_state!: EntityTable<SyncStateEntry, 'key'>
  conflicts!: EntityTable<ConflictEntry, 'id'>

  constructor(userId: string) {
    super(localDatabaseName(userId))
    this.version(1).stores({
      notebooks: 'id, parent_id',
      notes: 'id, notebook_id, updated_at',
      tags: 'id',
      note_tags: 'id, note_id, tag_id',
      templates: 'id',
      outbox: '++seq, mutation_id, id',
      sync_state: 'key',
      conflicts: 'id, entity_id',
    })
  }
}
