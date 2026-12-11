import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { buildNote, buildNoteTag, buildNotebook } from '@/helpers/entities'
import { closeTestDatabase, freshTestDatabase, TEST_USER_ID } from './test_database'
import { onLocalWrite, runWrite, writeEntities } from './writes'
import type { LocalDatabase } from './database'

let db: LocalDatabase
const now = '2026-01-01T00:00:00.000Z'

beforeEach(async () => {
  db = await freshTestDatabase()
})
afterEach(closeTestDatabase)

test('stores entities and queues one mutation per write, in order', async () => {
  const notebook = buildNotebook(
    { userId: TEST_USER_ID, id: 'nb', now },
    { name: 'Inbox', parentId: null, position: 1 }
  )
  const note = buildNote({ userId: TEST_USER_ID, id: 'n1', now }, { notebookId: 'nb' })

  await writeEntities(db, [
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
  ])

  expect(await db.notebooks.get('nb')).toEqual(notebook)
  expect(await db.notes.get('n1')).toEqual(note)
  const outbox = await db.outbox.orderBy('seq').toArray()
  expect(outbox.map((entry) => [entry.entity, entry.id, entry.payload])).toEqual([
    ['notebooks', 'nb', undefined],
    ['notes', 'n1', undefined],
  ])
  expect(new Set(outbox.map((entry) => entry.mutation_id)).size).toBe(2)
})

test('notifies local write listeners after a write, not after a read-only transaction', async () => {
  const listener = vi.fn()
  const unsubscribe = onLocalWrite(listener)
  const note = buildNote({ userId: TEST_USER_ID, id: 'n1', now }, { notebookId: 'nb' })

  await runWrite(db, (tx) => tx.all('notes'))
  await writeEntities(db, [{ entity: 'notes', record: note }])
  unsubscribe()
  await writeEntities(db, [{ entity: 'notes', record: note }])

  expect(listener).toHaveBeenCalledTimes(1)
})

test('does nothing for an empty write', async () => {
  await writeEntities(db, [])

  expect(await db.outbox.count()).toBe(0)
})

test('reads live rows inside a write transaction', async () => {
  const live = buildNote({ userId: TEST_USER_ID, id: 'n1', now }, { notebookId: 'nb' })
  const gone = {
    ...buildNote({ userId: TEST_USER_ID, id: 'n2', now }, { notebookId: 'nb' }),
    deleted_at: now,
  }
  await writeEntities(db, [
    { entity: 'notes', record: live },
    { entity: 'notes', record: gone },
  ])

  const read = await runWrite(db, async (tx) => ({
    one: await tx.get('notes', 'n2'),
    many: await tx.getMany('notes', ['n1', 'n2', 'missing']),
    all: await tx.all('notes'),
  }))

  expect(read.one).toBeUndefined()
  expect(read.many.map((n) => n.id)).toEqual(['n1'])
  expect(read.all.map((n) => n.id)).toEqual(['n1'])
})

test('serializes concurrent read-modify-writes', async () => {
  const note = buildNote({ userId: TEST_USER_ID, id: 'n1', now }, { notebookId: 'nb' })
  await writeEntities(db, [{ entity: 'notes', record: note }])
  const edit = (changes: { title?: string; body?: string }) =>
    runWrite(db, async (tx) => {
      const current = await tx.get('notes', 'n1')
      if (current) await tx.put([{ entity: 'notes', record: { ...current, ...changes } }])
    })

  await Promise.all([edit({ title: 'T' }), edit({ body: 'B' })])

  expect(await db.notes.get('n1')).toMatchObject({ title: 'T', body: 'B' })
})

test('reads live tag links through the note and tag indexes', async () => {
  const link = (id: string, noteId: string, tagId: string) =>
    buildNoteTag({ userId: TEST_USER_ID, id, now }, noteId, tagId)
  await writeEntities(db, [
    { entity: 'note_tags', record: link('l1', 'n1', 't1') },
    { entity: 'note_tags', record: link('l2', 'n2', 't1') },
    { entity: 'note_tags', record: { ...link('l3', 'n1', 't2'), deleted_at: now } },
  ])

  const read = await runWrite(db, async (tx) => ({
    byNote: await tx.linksBy('note_id', ['n1']),
    byTag: await tx.linksBy('tag_id', ['t1']),
  }))

  expect(read.byNote.map((l) => l.id)).toEqual(['l1'])
  expect(read.byTag.map((l) => l.id).sort()).toEqual(['l1', 'l2'])
})

test('keeps the transaction open for operations after a put', async () => {
  const note = buildNote({ userId: TEST_USER_ID, id: 'n1', now }, { notebookId: 'nb' })
  const conflict = { id: 'c', entity: 'notes' as const, entity_id: 'n0', copy_id: 'n1', created_at: now }

  await runWrite(db, async (tx) => {
    await tx.put([{ entity: 'notes', record: note }])
    await tx.addConflict(conflict)
  })

  expect(await db.conflicts.get('c')).toEqual(conflict)
})

test('tells which of some ids belong to rows deleted for good', async () => {
  const live = buildNotebook(
    { userId: TEST_USER_ID, id: 'nb-live', now },
    { name: 'Live', parentId: null, position: 1 }
  )
  const gone = {
    ...buildNotebook(
      { userId: TEST_USER_ID, id: 'nb-gone', now },
      { name: 'Gone', parentId: null, position: 2 }
    ),
    deleted_at: now,
  }
  await writeEntities(db, [
    { entity: 'notebooks', record: live },
    { entity: 'notebooks', record: gone },
  ])

  const deleted = await runWrite(db, (tx) => tx.deletedIds('notebooks', ['nb-live', 'nb-gone', 'nb-unknown']))

  expect(deleted).toEqual(['nb-gone'])
})
