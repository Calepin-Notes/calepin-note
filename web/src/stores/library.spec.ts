import { afterEach, expect, test } from 'vitest'
import { buildNotebook } from '@/helpers/entities'
import { TEST_USER_ID } from '@/db/test_database'
import { useLocalDatabase } from '@/db/session'
import { eventually, startTestLibrary } from '@/test/library'
import { useLibraryStore } from './library'

afterEach(() => useLibraryStore().stop())

test('starts ready with empty live data', async () => {
  const library = await startTestLibrary()

  expect(library.ready).toBe(true)
  expect(library.userId).toBe(TEST_USER_ID)
  expect(library.notebooks).toEqual([])
})

test('reflects writes and hides soft-deleted rows', async () => {
  const library = await startTestLibrary()
  const notebook = buildNotebook(library.newContext(), { name: 'Inbox', parentId: null, position: 1 })

  await library.transact((tx) => tx.put([{ entity: 'notebooks', record: notebook }]))
  await eventually(() => expect(library.notebooks).toHaveLength(1))
  await library.transact((tx) =>
    tx.put([{ entity: 'notebooks', record: { ...notebook, deleted_at: notebook.created_at } }])
  )

  await eventually(() => expect(library.notebooks).toHaveLength(0))
  expect(await useLocalDatabase().outbox.count()).toBe(2)
})

test('stop clears the data and refuses writes', async () => {
  const library = await startTestLibrary()

  await library.stop()

  expect(library.ready).toBe(false)
  expect(() => library.newContext()).toThrow()
})

test('saves registered pending work before closing', async () => {
  const library = await startTestLibrary()
  const notebook = await library.transact(async (tx) => {
    const record = buildNotebook(library.newContext(), { name: 'Draft', parentId: null, position: 1 })
    await tx.put([{ entity: 'notebooks', record }])
    return record
  })
  library.onBeforeStop(() =>
    library.transact((tx) => tx.put([{ entity: 'notebooks', record: { ...notebook, name: 'Saved' } }]))
  )

  await library.stop()
  await library.start(TEST_USER_ID)

  expect(library.notebooks.map((item) => item.name)).toEqual(['Saved'])
})

test('serializes concurrent starts', async () => {
  const library = await startTestLibrary()
  await library.stop()

  await Promise.all([library.start(TEST_USER_ID), library.start(TEST_USER_ID)])

  expect(library.ready).toBe(true)
  await expect(library.transact((tx) => tx.all('notebooks'))).resolves.toEqual([])
})

test('keeps soft-deleted notebooks in the unfiltered rows', async () => {
  const library = await startTestLibrary()
  const record = buildNotebook(library.newContext(), { name: 'Old', parentId: null, position: 1 })

  await library.transact((tx) =>
    tx.put([{ entity: 'notebooks', record: { ...record, deleted_at: record.created_at } }])
  )

  await eventually(() => expect(library.notebookRows.map((item) => item.id)).toEqual([record.id]))
  expect(library.notebooks).toEqual([])
})
