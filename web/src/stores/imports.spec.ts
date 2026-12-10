import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useLocalDatabase } from '@/db/session'
import type { ImportedNote } from '@/helpers/import_note'
import { useImportsStore } from './imports'
import { useNotebooksStore } from './notebooks'
import { useTagsStore } from './tags'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

function imported(overrides: Partial<ImportedNote>): ImportedNote {
  return {
    path: 'note.md',
    notebook: [],
    title: 'Note',
    body: 'Body',
    tags: [],
    status: 'none',
    pinned: false,
    created_at: '2024-05-01T08:00:00.000Z',
    updated_at: '2024-06-01T09:00:00.000Z',
    images: 0,
    truncated: false,
    ...overrides,
  }
}

test('writes notes, notebooks and tags with their outbox entries', async () => {
  const imports = useImportsStore()
  const db = useLocalDatabase()
  const outboxBefore = await db.outbox.count()
  imports.begin()
  imports.expect(2, [])

  await imports.writeBatch(
    [imported({ notebook: ['Work'], title: 'Roadmap', tags: ['plan'] }), imported({ title: 'Loose' })],
    null
  )

  const notes = await db.notes.toArray()
  const work = (await db.notebooks.toArray()).find((notebook) => notebook.name === 'Work')
  expect(notes.map((note) => [note.title, note.notebook_id]).toSorted()).toEqual(
    [
      ['Loose', inboxId],
      ['Roadmap', work?.id],
    ].toSorted()
  )
  expect(notes.every((note) => note.created_at === '2024-05-01T08:00:00.000Z')).toBe(true)
  expect((await db.tags.toArray()).map((tag) => tag.name)).toEqual(['plan'])
  expect(await db.note_tags.count()).toBe(1)
  // 1 notebook, 1 tag, 2 notes, 1 link.
  expect((await db.outbox.count()) - outboxBefore).toBe(5)
})

test('publishes the report when the import ends', async () => {
  const imports = useImportsStore()
  imports.begin()
  imports.expect(3, [{ path: 'budget.pdf', reason: 'unsupported' }])

  await imports.writeBatch([imported({ notebook: ['Work'], images: 2 }), imported({ truncated: true })], null)
  imports.skip({ path: 'broken.md', reason: 'unreadable' })
  expect(imports.progress).toEqual({ done: 3, total: 3 })
  expect(imports.report).toBeNull()
  imports.finish()

  expect(imports.report).toEqual({
    notebooks: 1,
    notes: 2,
    tags: 0,
    images: 2,
    truncated: 1,
    skipped: [
      { path: 'budget.pdf', reason: 'unsupported' },
      { path: 'broken.md', reason: 'unreadable' },
    ],
  })
  expect(imports.busy).toBe(false)
  expect(imports.progress).toBeNull()
})

test('runs one import at a time', () => {
  const imports = useImportsStore()

  expect(imports.begin()).toBe(true)
  expect(imports.begin()).toBe(false)
  imports.finish()
  expect(imports.begin()).toBe(true)
})

test('reuses notebooks and tags created by an earlier batch', async () => {
  const imports = useImportsStore()
  imports.begin()
  imports.expect(2, [])

  await imports.writeBatch([imported({ notebook: ['Work'], tags: ['plan'] })], null)
  await imports.writeBatch([imported({ notebook: ['work'], tags: ['Plan'] })], null)
  imports.finish()

  expect(imports.report).toMatchObject({ notebooks: 1, tags: 1, notes: 2 })
  await eventually(() =>
    expect(useNotebooksStore().all.map((notebook) => notebook.name)).toEqual(['Inbox', 'Work'])
  )
  await eventually(() => expect(useTagsStore().all).toHaveLength(1))
})

test('imports under the chosen notebook', async () => {
  const imports = useImportsStore()
  const target = await useNotebooksStore().create({ name: 'Archive', parentId: null })
  imports.begin()

  await imports.writeBatch([imported({ notebook: ['2023'] }), imported({ title: 'Loose' })], target.id)

  const db = useLocalDatabase()
  const year = (await db.notebooks.toArray()).find((notebook) => notebook.name === '2023')
  expect(year?.parent_id).toBe(target.id)
  expect((await db.notes.toArray()).find((note) => note.title === 'Loose')?.notebook_id).toBe(target.id)
})

test('keeps the failure reason and what was already counted', async () => {
  const imports = useImportsStore()
  imports.begin()
  await imports.writeBatch([imported({})], null)

  imports.finish('disk full')

  expect(imports.report).toMatchObject({ notes: 1, failed: 'disk full' })
})

test('dismisses the report', () => {
  const imports = useImportsStore()
  imports.begin()
  imports.finish()

  imports.dismiss()

  expect(imports.report).toBeNull()
})
