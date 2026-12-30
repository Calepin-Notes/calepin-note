import { afterEach, expect, test, vi } from 'vitest'
import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { buildNote, buildNotebook } from '@/helpers/entities'
import { TEST_USER_ID, upgradeDatabase } from '@/db/test_database'
import { LocalDatabaseOutdatedError, useLocalDatabase } from '@/db/session'
import { eventually, startTestLibrary } from '@/test/library'
import { upgradeGraceMs, useLibraryStore } from './library'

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

test('mirrors notes without their bodies, with an excerpt of the body', async () => {
  const library = await startTestLibrary()
  const note = buildNote(library.newContext(), { notebookId: 'nb', title: 'Plan', body: '# Steps\n\nFirst' })

  await library.transact((tx) => tx.put([{ entity: 'notes', record: note }]))

  await eventually(() => expect(library.notes).toHaveLength(1))
  expect(library.notes[0]).toMatchObject({ id: note.id, title: 'Plan', excerpt: 'Steps' })
  expect(library.notes[0]).not.toHaveProperty('body')
})

test('saving a body does not read every note body again', async () => {
  const library = await startTestLibrary()
  const notes = ['a', 'b', 'c'].map((id) =>
    buildNote({ ...library.newContext(), id }, { notebookId: 'nb', body: `Body ${id}` })
  )
  await library.transact((tx) => tx.put(notes.map((record) => ({ entity: 'notes' as const, record }))))
  await eventually(() => expect(library.notes).toHaveLength(3))
  const readAll = vi.spyOn(useLocalDatabase().notes, 'toArray')

  await library.transact(async (tx) => {
    const stored = await tx.get('notes', 'a')
    if (stored) await tx.put([{ entity: 'notes', record: { ...stored, body: 'Edited' } }])
  })

  await eventually(() => expect(library.notes.find((note) => note.id === 'a')?.excerpt).toBe('Edited'))
  expect(readAll).not.toHaveBeenCalled()
})

test('observes one full note, body included, until unsubscribed', async () => {
  const library = await startTestLibrary()
  const note = buildNote(library.newContext(), { notebookId: 'nb', body: 'Start' })
  await library.transact((tx) => tx.put([{ entity: 'notes', record: note }]))
  const seen: (string | undefined)[] = []

  const stop = library.observeNote(note.id, (row) => seen.push(row?.body))
  await eventually(() => expect(seen).toEqual(['Start']))
  await library.transact((tx) => tx.put([{ entity: 'notes', record: { ...note, body: 'Next' } }]))
  await eventually(() => expect(seen).toEqual(['Start', 'Next']))
  stop()
  await library.transact((tx) => tx.put([{ entity: 'notes', record: { ...note, body: 'Unseen' } }]))

  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(seen).toEqual(['Start', 'Next'])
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

test('flags a failure reported from outside the mirrors', async () => {
  const library = await startTestLibrary()

  library.reportFailure()

  expect(library.failed).toBe(true)
})

test('ignores a failure reported once the library is stopped', async () => {
  const library = await startTestLibrary()
  await library.stop()

  library.reportFailure()

  expect(library.failed).toBe(false)
})

test('gives way to a newer version: last edits saved first, then nothing written any more', async () => {
  const library = await startTestLibrary()
  const note = buildNote(library.newContext(), { notebookId: 'nb' })
  library.onBeforeStop(() =>
    library.transact((tx) => tx.put([{ entity: 'notes', record: { ...note, body: 'Typed last' } }]))
  )

  const newer = await upgradeDatabase(useLocalDatabase().name)

  expect(library.outdated).toBe(true)
  expect(await newer.table('notes').get(note.id)).toMatchObject({ body: 'Typed last' })
  await expect(
    library.transact((tx) => tx.put([{ entity: 'notes', record: { ...note, body: 'Old shape' } }]))
  ).rejects.toThrow()
  expect(await newer.table('notes').get(note.id)).toMatchObject({ body: 'Typed last' })
  newer.close()
})

test('never holds the upgrade back when the last edits cannot be saved in time', async () => {
  const library = await startTestLibrary()
  library.onBeforeStop(() => new Promise(() => undefined))
  const started = Date.now()

  const newer = await upgradeDatabase(useLocalDatabase().name)

  expect(newer.isOpen()).toBe(true)
  expect(Date.now() - started).toBeLessThan(upgradeGraceMs * 2)
  newer.close()
})

test('says so when the database already belongs to a newer version', async () => {
  const library = await startTestLibrary()
  const name = useLocalDatabase().name
  await library.stop()
  const newer = await upgradeDatabase(name)

  await expect(library.start(TEST_USER_ID)).rejects.toBeInstanceOf(LocalDatabaseOutdatedError)

  expect(library).toMatchObject({ outdated: true, ready: false })
  newer.close()
})

test('a database deleted elsewhere is a failure, not an update', async () => {
  const library = await startTestLibrary()

  await Dexie.delete(useLocalDatabase().name)

  expect(library).toMatchObject({ failed: true, outdated: false })
})
