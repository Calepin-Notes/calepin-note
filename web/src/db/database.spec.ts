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

test('upgrades v1 notes with their summaries, without bodies', async () => {
  await seedVersion1()

  const db = new LocalDatabase(name)
  await db.open()

  const summaries = await db.note_summaries.toArray()
  expect(summaries).toMatchObject([{ id: 'n1', title: 'Kept', excerpt: '' }])
  expect(summaries[0]).not.toHaveProperty('body')
  db.close()
})

test('upgrades a v4 database: notes get summaries, the outbox and sync state are kept', async () => {
  const v4 = new Dexie(name)
  v4.version(4).stores({
    notebooks: 'id, parent_id',
    notes: 'id, notebook_id, updated_at',
    tags: 'id',
    note_tags: 'id, note_id, tag_id',
    templates: 'id',
    outbox: '++seq, [entity+id]',
    bases: '[entity+id]',
    sync_state: 'key',
    conflicts: 'id, entity_id, copy_id',
    sync_failures: '[entity+id]',
    agent_activity: 'id, created_at',
  })
  const note = buildNote(
    { userId: 'u', id: 'n1', now },
    { notebookId: 'nb', title: 'Offline', body: 'Unsynced\nedit' }
  )
  await v4.table('notes').put(note)
  await v4.table('outbox').add({ entity: 'notes', id: 'n1', mutation_id: 'm1' })
  await v4.table('sync_state').put({ key: 'last_seq', value: 42 })
  v4.close()

  const db = new LocalDatabase(name)
  await db.open()

  expect(await db.note_summaries.get('n1')).toMatchObject({ title: 'Offline', excerpt: 'Unsynced' })
  expect(await db.notes.get('n1')).toEqual(note)
  expect(await db.outbox.count()).toBe(1)
  expect((await db.sync_state.get('last_seq'))?.value).toBe(42)
  db.close()
})

test('upgrades a v5 database: the attachment tables are added, nothing else changes', async () => {
  const v5 = new Dexie(name)
  v5.version(5).stores({
    notebooks: 'id, parent_id',
    notes: 'id, notebook_id, updated_at',
    tags: 'id',
    note_tags: 'id, note_id, tag_id',
    templates: 'id',
    outbox: '++seq, [entity+id]',
    bases: '[entity+id]',
    sync_state: 'key',
    conflicts: 'id, entity_id, copy_id',
    sync_failures: '[entity+id]',
    agent_activity: 'id, created_at',
    note_summaries: 'id',
  })
  await v5.table('sync_state').put({ key: 'last_seq', value: 7 })
  v5.close()

  const db = new LocalDatabase(name)
  await db.open()

  expect((await db.sync_state.get('last_seq'))?.value).toBe(7)
  expect(await db.attachments.count()).toBe(0)
  expect(await db.attachment_blobs.count()).toBe(0)
  expect(await db.attachment_deletions.count()).toBe(0)
  db.close()
})

test('finds attachments by note and by upload state', async () => {
  const db = new LocalDatabase(name)
  const base = {
    user_id: 'u',
    revision: 0,
    sync_seq: 0,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    filename: 'a.webp',
    mime_type: 'image/webp' as const,
    size_bytes: 1,
    sha256: 'h',
  }
  await db.attachments.bulkPut([
    { ...base, id: 'a', note_id: 'n1', upload_state: 'pending' },
    { ...base, id: 'b', note_id: 'n1', upload_state: 'uploaded' },
    { ...base, id: 'c', note_id: 'n2', upload_state: 'pending' },
  ])

  expect((await db.attachments.where('note_id').equals('n1').toArray()).map((row) => row.id)).toEqual([
    'a',
    'b',
  ])
  expect(
    (await db.attachments.where('upload_state').equals('pending').toArray()).map((row) => row.id)
  ).toEqual(['a', 'c'])
  db.close()
})

test('upgrades a v6 database: the GitHub snippet cache is added, nothing else changes', async () => {
  const v6 = new Dexie(name)
  v6.version(6).stores({
    notebooks: 'id, parent_id',
    notes: 'id, notebook_id, updated_at',
    tags: 'id',
    note_tags: 'id, note_id, tag_id',
    templates: 'id',
    outbox: '++seq, [entity+id]',
    bases: '[entity+id]',
    sync_state: 'key',
    conflicts: 'id, entity_id, copy_id',
    sync_failures: '[entity+id]',
    agent_activity: 'id, created_at',
    note_summaries: 'id',
    attachments: 'id, note_id, upload_state',
    attachment_blobs: 'id',
    attachment_deletions: 'id',
  })
  await v6.table('sync_state').put({ key: 'last_seq', value: 9 })
  v6.close()

  const db = new LocalDatabase(name)
  await db.open()

  expect((await db.sync_state.get('last_seq'))?.value).toBe(9)
  expect(await db.github_snippets.count()).toBe(0)
  db.close()
})

test('lists GitHub snippets by fetch date, for pruning', async () => {
  const db = new LocalDatabase(name)
  const snippet = { code: 'x', start_line: 1, end_line: 1, truncated: false }
  await db.github_snippets.bulkPut([
    {
      ...snippet,
      key: 'recent',
      fetched_at: '2026-01-01T00:00:00.000Z',
      used_at: '2026-12-10T00:00:00.000Z',
    },
    { ...snippet, key: 'old', fetched_at: '2026-06-01T00:00:00.000Z', used_at: '2026-06-01T00:00:00.000Z' },
  ])

  expect(await db.github_snippets.orderBy('used_at').primaryKeys()).toEqual(['old', 'recent'])
  db.close()
})

test('upgrades a v7 database: the task check cache is added, nothing else changes', async () => {
  const v7 = new Dexie(name)
  v7.version(7).stores({
    notebooks: 'id, parent_id',
    notes: 'id, notebook_id, updated_at',
    tags: 'id',
    note_tags: 'id, note_id, tag_id',
    templates: 'id',
    outbox: '++seq, [entity+id]',
    bases: '[entity+id]',
    sync_state: 'key',
    conflicts: 'id, entity_id, copy_id',
    sync_failures: '[entity+id]',
    agent_activity: 'id, created_at',
    note_summaries: 'id',
    attachments: 'id, note_id, upload_state',
    attachment_blobs: 'id',
    attachment_deletions: 'id',
    github_snippets: 'key, fetched_at',
  })
  await v7.table('sync_state').put({ key: 'last_seq', value: 9 })
  await v7.table('github_snippets').put({ key: 'k', code: 'x', fetched_at: '2026-12-10T00:00:00.000Z' })
  v7.close()

  const db = new LocalDatabase(name)
  await db.open()

  expect(db.verno).toBe(12)
  expect((await db.sync_state.get('last_seq'))?.value).toBe(9)
  expect(await db.github_snippets.count()).toBe(1)
  expect(await db.task_checks.count()).toBe(0)
  db.close()
})

test('lists task checks by date, for pruning', async () => {
  const db = new LocalDatabase(name)
  await db.task_checks.bulkPut([
    { id: 'recent', at: '2026-12-10T00:00:00.000Z', count: 1 },
    { id: 'old', at: '2026-01-01T00:00:00.000Z', count: 2 },
  ])

  expect(await db.task_checks.orderBy('at').primaryKeys()).toEqual(['old', 'recent'])
  db.close()
})

test('upgrades a v8 database: the public links table is added empty, the cursor is kept', async () => {
  const v8 = new Dexie(name)
  v8.version(8).stores({
    notebooks: 'id, parent_id',
    notes: 'id, notebook_id, updated_at',
    tags: 'id',
    note_tags: 'id, note_id, tag_id',
    templates: 'id',
    outbox: '++seq, [entity+id]',
    bases: '[entity+id]',
    sync_state: 'key',
    conflicts: 'id, entity_id, copy_id',
    sync_failures: '[entity+id]',
    agent_activity: 'id, created_at',
    note_summaries: 'id',
    attachments: 'id, note_id, upload_state',
    attachment_blobs: 'id',
    attachment_deletions: 'id',
    github_snippets: 'key, fetched_at',
    task_checks: 'id, at',
  })
  await v8.table('sync_state').put({ key: 'last_seq', value: 9 })
  await v8.table('notes').put(buildNote({ userId: 'u', id: 'n1', now }, { notebookId: 'nb', title: 'Kept' }))
  v8.close()

  const db = new LocalDatabase(name)
  await db.open()

  expect(db.verno).toBe(12)
  expect((await db.sync_state.get('last_seq'))?.value).toBe(9)
  expect(await db.notes.count()).toBe(1)
  expect(await db.shared_notes.count()).toBe(0)
  db.close()
})

test('finds the public links of a note', async () => {
  const db = new LocalDatabase(name)
  const base = { user_id: 'u', revision: 1, sync_seq: 1, created_at: now, updated_at: now, deleted_at: null }
  await db.shared_notes.bulkPut([
    { ...base, id: 's1', note_id: 'n1', public_slug: 'a', revoked_at: now },
    { ...base, id: 's2', note_id: 'n1', public_slug: 'b', revoked_at: null },
    { ...base, id: 's3', note_id: 'n2', public_slug: 'c', revoked_at: null },
  ])

  expect(await db.shared_notes.where('note_id').equals('n1').primaryKeys()).toEqual(['s1', 's2'])
  db.close()
})

test('upgrades a v9 database: stored templates get a null gallery key, other fields kept', async () => {
  const v9 = new Dexie(name)
  v9.version(9).stores({ templates: 'id', shared_notes: 'id, note_id' })
  const base = { user_id: 'u', revision: 1, sync_seq: 3, created_at: now, updated_at: now, deleted_at: null }
  await v9.table('templates').put({ ...base, id: 't1', title: 'Daily', body: '# Day' })
  v9.close()

  const db = new LocalDatabase(name)
  await db.open()

  expect(db.verno).toBe(12)
  expect(await db.templates.get('t1')).toEqual({
    ...base,
    id: 't1',
    title: 'Daily',
    body: '# Day',
    catalog_key: null,
  })
  expect(await db.outbox.count()).toBe(0)
  db.close()
})

test('upgrades a v10 database: a snippet was last used when fetched, garbled binary files go', async () => {
  const v10 = new Dexie(name)
  v10.version(10).stores({ github_snippets: 'key, fetched_at', notes: 'id, notebook_id, updated_at' })
  const snippet = { start_line: 1, end_line: 1, truncated: false, fetched_at: '2026-12-10T00:00:00.000Z' }
  await v10.table('github_snippets').bulkPut([
    { ...snippet, key: 'text', code: 'const a = 1' },
    { ...snippet, key: 'nul', code: 'PNG\0\0' },
    { ...snippet, key: 'undecodable', code: '\uFFFDPNG' },
  ])
  v10.close()

  const db = new LocalDatabase(name)
  await db.open()

  expect(db.verno).toBe(12)
  expect(await db.github_snippets.toArray()).toEqual([
    { ...snippet, key: 'text', code: 'const a = 1', used_at: '2026-12-10T00:00:00.000Z' },
  ])
  db.close()
})

test('upgrades a v11 database: the assistant prompts table is added empty, nothing else changes', async () => {
  const v11 = new Dexie(name)
  v11.version(11).stores({ templates: 'id', outbox: '++seq, mutation_id, [entity+id]', sync_state: 'key' })
  await v11.table('templates').put({ id: 't1', title: 'Daily' })
  await v11.table('outbox').add({ entity: 'templates', id: 't1', mutation_id: 'm1' })
  await v11.table('sync_state').put({ key: 'last_seq', value: 12 })
  v11.close()

  const db = new LocalDatabase(name)
  await db.open()

  expect(db.verno).toBe(12)
  expect(await db.assistant_prompts.count()).toBe(0)
  expect(await db.templates.get('t1')).toEqual({ id: 't1', title: 'Daily' })
  expect(await db.outbox.toArray()).toEqual([{ seq: 1, entity: 'templates', id: 't1', mutation_id: 'm1' }])
  expect((await db.sync_state.get('last_seq'))?.value).toBe(12)
  db.close()
})
