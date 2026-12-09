import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, expect, test } from 'vitest'
import { buildNote } from '@/helpers/entities'
import { buildMutation } from '@/helpers/outbox'
import { LocalDatabase } from './database'

const name = 'calepin-migration-test'
const now = '2026-01-01T00:00:00.000Z'

afterEach(() => Dexie.delete(name))

/** A database as phase 2/3 created it (schema version 1). */
async function seedVersion1(): Promise<void> {
  const v1 = new Dexie(name)
  v1.version(1).stores({
    notebooks: 'id, parent_id',
    notes: 'id, notebook_id, updated_at',
    tags: 'id',
    note_tags: 'id, note_id, tag_id',
    templates: 'id',
    outbox: '++seq, mutation_id, id',
    sync_state: 'key',
    conflicts: 'id, entity_id',
  })
  const note = buildNote({ userId: 'u', id: 'n1', now }, { notebookId: 'nb', title: 'Kept' })
  await v1.table('notes').put(note)
  await v1.table('outbox').add(buildMutation('notes', note, 'm1'))
  const edited: typeof note = { ...note, title: 'Kept 2' }
  await v1.table('outbox').add(buildMutation('notes', edited, 'm2'))
  v1.close()
}

test('upgrades v1 outbox entries to references, keeping order and data', async () => {
  await seedVersion1()

  const db = new LocalDatabase(name)
  await db.open()

  expect(await db.outbox.orderBy('seq').toArray()).toEqual([
    { seq: 1, entity: 'notes', id: 'n1', mutation_id: 'm1' },
    { seq: 2, entity: 'notes', id: 'n1', mutation_id: 'm2' },
  ])
  expect(await db.outbox.where('[entity+id]').equals(['notes', 'n1']).count()).toBe(2)
  expect((await db.notes.get('n1'))?.title).toBe('Kept')
  expect(await db.bases.count()).toBe(0)
  db.close()
})

test('stores bases under an entity and id compound key', async () => {
  const db = new LocalDatabase(name)
  await db.open()

  await db.bases.put({ entity: 'notes', id: 'n1', record: { title: 'A' } })
  await db.bases.put({ entity: 'tags', id: 'n1', record: { name: 'B' } })

  expect((await db.bases.get(['notes', 'n1']))?.record).toEqual({ title: 'A' })
  expect(await db.bases.count()).toBe(2)
  db.close()
})

test('stores sync failures under an entity and id compound key', async () => {
  const db = new LocalDatabase(name)
  await db.open()

  await db.sync_failures.put({ entity: 'notes', id: 'n1', reason: 'invalid', created_at: now })

  expect(await db.sync_failures.get(['notes', 'n1'])).toMatchObject({ reason: 'invalid' })
  db.close()
})

test('keeps agent activity in its own table, indexed by date', async () => {
  const db = new LocalDatabase(name)
  await db.open()

  await db.agent_activity.bulkPut([
    {
      id: 'a1',
      user_id: 'u',
      sync_seq: 1,
      token_id: null,
      token_name: 'agent',
      tool: 'read_note',
      action: 'read',
      note_id: null,
      created_at: '2026-01-02T00:00:00.000Z',
    },
  ])

  expect(await db.agent_activity.where('created_at').above(now).count()).toBe(1)
  db.close()
})
