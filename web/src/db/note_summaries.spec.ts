import { closeTestDatabase, freshTestDatabase } from './test_database'
import { afterEach, expect, test } from 'vitest'
import type { DBCoreMutateRequest, DBCoreTransaction } from 'dexie'
import { buildNote } from '@/helpers/entities'
import { writeEntities } from './writes'
import { summaryMutation, withSummaries } from './note_summaries'

const now = '2026-01-15T10:00:00.000Z'
const note = (id: string, body = `Body ${id}`) =>
  buildNote({ userId: 'u', id, now }, { notebookId: 'nb', body })

afterEach(closeTestDatabase)

test('a local write stores the summary with the note', async () => {
  const db = await freshTestDatabase()

  await writeEntities(db, [{ entity: 'notes', record: note('n1', '# Title\nText') }])

  const summary = await db.note_summaries.get('n1')
  expect(summary).toMatchObject({ id: 'n1', excerpt: 'Title' })
  expect(summary).not.toHaveProperty('body')
})

test('direct table writes, updates and deletes keep summaries in step', async () => {
  const db = await freshTestDatabase()

  await db.notes.bulkPut([note('a'), note('b'), note('c')])
  await db.notes.update('a', { body: 'Changed', pinned: true })
  await db.notes.delete('b')

  expect(await db.note_summaries.toArray()).toMatchObject([
    { id: 'a', excerpt: 'Changed', pinned: true },
    { id: 'c', excerpt: 'Body c' },
  ])
})

test('clearing the notes clears the summaries', async () => {
  const db = await freshTestDatabase()
  await db.notes.bulkPut([note('a'), note('b')])

  await db.notes.clear()

  expect(await db.note_summaries.count()).toBe(0)
})

test('a large bulk write (beyond Dexie batching thresholds) gets every summary', async () => {
  const db = await freshTestDatabase()
  const notes = Array.from({ length: 300 }, (_, index) => note(`n${index}`))

  await db.notes.bulkPut(notes)

  expect(await db.note_summaries.count()).toBe(300)
})

test('a failed add stores no summary', async () => {
  const db = await freshTestDatabase()
  await db.notes.add(note('a', 'Original'))

  await expect(db.notes.add(note('a', 'Duplicate'))).rejects.toThrow()

  expect((await db.note_summaries.get('a'))?.excerpt).toBe('Original')
})

test('a write aborted after the note was stored leaves no summary', async () => {
  const db = await freshTestDatabase()

  await expect(
    db.transaction('rw', db.notes, async () => {
      await db.notes.put(note('a'))
      throw new Error('abort')
    })
  ).rejects.toThrow('abort')

  expect(await db.note_summaries.count()).toBe(0)
})

test('read-write transactions on notes include the summaries, others are untouched', () => {
  expect(withSummaries(['notes', 'outbox'], 'readwrite')).toEqual(['notes', 'outbox', 'note_summaries'])
  expect(withSummaries(['notes'], 'readonly')).toEqual(['notes'])
  expect(withSummaries(['tags'], 'readwrite')).toEqual(['tags'])
  expect(withSummaries(['notes', 'note_summaries'], 'readwrite')).toEqual(['notes', 'note_summaries'])
})

test('mirrors deletes and skips the values that failed', () => {
  const trans = {} as DBCoreTransaction
  const put: DBCoreMutateRequest = { type: 'put', trans, values: [note('a'), note('b')] }
  const remove: DBCoreMutateRequest = { type: 'delete', trans, keys: ['a'] }
  const ok = { numFailures: 0, failures: {}, lastResult: null }

  const summaries = summaryMutation(put, { ...ok, numFailures: 1, failures: { 0: new Error('x') } })

  expect(summaries.type === 'put' && summaries.values.map((value: { id: string }) => value.id)).toEqual(['b'])
  expect(summaryMutation(remove, ok)).toEqual({ type: 'delete', trans, keys: ['a'] })
})
