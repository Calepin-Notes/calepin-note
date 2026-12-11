import { afterEach, beforeEach, expect, test } from 'vitest'
import { entityFieldLimits } from '@calepin/shared'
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
    inlineImages: [],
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
  expect(imports.progress).toEqual({ done: 3, total: 3, images: 0 })
  expect(imports.report).toBeNull()
  imports.finish()

  expect(imports.report).toEqual({
    kind: 'import',
    notebooks: 1,
    notes: 2,
    tags: 0,
    images: 0,
    imageFailures: [],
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

test('gives the id of each note written, in order', async () => {
  const imports = useImportsStore()
  imports.begin()

  const ids = await imports.writeBatch([imported({ title: 'A' }), imported({ title: 'B' })], null)

  const notes = await useLocalDatabase().notes.bulkGet(ids)
  expect(notes.map((note) => note?.title)).toEqual(['A', 'B'])
  expect(await imports.writeBatch([], null)).toEqual([])
})

test('writes image references in a stored note, keeping its dates and queuing the change', async () => {
  const imports = useImportsStore()
  const db = useLocalDatabase()
  imports.begin()
  const [id = ''] = await imports.writeBatch(
    [imported({ body: 'A <!-- image: a.png --> B <!-- image: b.png -->' })],
    null
  )
  const outboxBefore = await db.outbox.count()

  const used = await imports.writeImageReferences(id, [
    { name: 'a.png', reference: '![a](attachment:1)' },
    { name: 'b.png', reference: null },
  ])

  expect(used).toEqual([0])
  expect(await db.notes.get(id)).toMatchObject({
    body: 'A ![a](attachment:1) B <!-- image: b.png -->',
    updated_at: '2024-06-01T09:00:00.000Z',
  })
  expect((await db.outbox.count()) - outboxBefore).toBe(1)
})

test('writes nothing when no marker is replaced or the note is gone', async () => {
  const imports = useImportsStore()
  const db = useLocalDatabase()
  imports.begin()
  const [id = ''] = await imports.writeBatch([imported({ body: '<!-- image: a.png -->' })], null)
  const outboxBefore = await db.outbox.count()

  expect(await imports.writeImageReferences(id, [{ name: 'a.png', reference: null }])).toEqual([])
  expect(await imports.writeImageReferences('missing', [{ name: 'a.png', reference: 'x' }])).toEqual([])
  expect(await db.outbox.count()).toBe(outboxBefore)
})

test('leaves the markers when the references would outgrow the note', async () => {
  const imports = useImportsStore()
  imports.begin()
  const marker = '<!-- image: a.png -->'
  const body = marker + 'x'.repeat(entityFieldLimits.body - marker.length)
  const [id = ''] = await imports.writeBatch([imported({ body })], null)

  const used = await imports.writeImageReferences(id, [
    { name: 'a.png', reference: `![a](${'y'.repeat(40)})` },
  ])

  expect(used).toEqual([])
  expect((await useLocalDatabase().notes.get(id))?.body).toBe(body)
})

test('reports the images attached and left out, and counts them in the progress', () => {
  const imports = useImportsStore()
  const missing = { note: 'a.md', name: 'a.png', reason: 'missing' as const }
  imports.begin('reattach')
  imports.expect(2, [])

  imports.recordImages({ attached: 2, failures: [missing] })
  imports.advance()
  expect(imports.progress).toEqual({ done: 1, total: 2, images: 2 })
  imports.finish()

  expect(imports.report).toMatchObject({ kind: 'reattach', notes: 0, images: 2, imageFailures: [missing] })
})
