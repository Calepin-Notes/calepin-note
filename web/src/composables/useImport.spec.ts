import { strToU8, zipSync } from 'fflate'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { noteMarkdown } from '@calepin/shared'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { useLocalDatabase } from '@/db/session'
import * as report from '@/helpers/import_report'
import { useImportsStore } from '@/stores/imports'
import { useImport } from './useImport'

beforeEach(startLibraryWithInbox)
afterEach(async () => {
  vi.restoreAllMocks()
  await cleanUpLibraryTest()
})

function picked(name: string, content: BlobPart, folderPath = ''): File {
  const file = new File([content], name, { lastModified: Date.UTC(2024, 0, 2) })
  Object.defineProperty(file, 'webkitRelativePath', { value: folderPath })
  return file
}

test('imports a folder of Markdown and HTML files into nested notebooks', async () => {
  const { importFiles } = withSetup(useImport).result

  await importFiles(
    [
      picked('roadmap.md', '# Roadmap\n\nShip it', 'export/Work/Projects/roadmap.md'),
      picked(
        'Pie.html',
        '<title>Pie</title><h1>Pie</h1><p>Bake <img src="pie.png"></p>',
        'export/Home/Pie.html'
      ),
      picked('.DS_Store', 'x', 'export/.DS_Store'),
      picked('budget.pdf', 'x', 'export/budget.pdf'),
    ],
    null
  )

  const db = useLocalDatabase()
  const notes = await db.notes.toArray()
  expect(notes.map((note) => [note.title, note.body]).toSorted()).toEqual([
    ['Pie', 'Bake <!-- image: pie.png -->'],
    ['Roadmap', 'Ship it'],
  ])
  expect((await db.notebooks.toArray()).map((notebook) => notebook.name).toSorted()).toEqual([
    'Home',
    'Inbox',
    'Projects',
    'Work',
  ])
  expect(useImportsStore().report).toEqual({
    notebooks: 3,
    notes: 2,
    tags: 0,
    images: 1,
    truncated: 0,
    skipped: [{ path: 'export/budget.pdf', reason: 'unsupported' }],
  })
})

test('restores an exported archive with tags, status and dates', async () => {
  const text = noteMarkdown(
    {
      id: '0193a000-0000-7000-8000-000000000001',
      title: 'Groceries',
      notebook: ['Home', 'Errands'],
      tags: ['food'],
      status: 'active',
      pinned: true,
      created_at: '2023-01-01T10:00:00.000Z',
      updated_at: '2023-02-02T11:30:00.000Z',
    },
    '- milk\n'
  )
  const zip = zipSync({ 'Home/Errands/Groceries.md': strToU8(text) })
  const { importFiles } = withSetup(useImport).result

  await importFiles([picked('export.zip', zip as Uint8Array<ArrayBuffer>)], null)

  const db = useLocalDatabase()
  const [note] = await db.notes.toArray()
  expect(note).toMatchObject({
    title: 'Groceries',
    body: '- milk\n',
    status: 'active',
    pinned: true,
    created_at: '2023-01-01T10:00:00.000Z',
    updated_at: '2023-02-02T11:30:00.000Z',
  })
  expect(note?.id).not.toBe('0193a000-0000-7000-8000-000000000001')
  expect((await db.tags.toArray()).map((tag) => tag.name)).toEqual(['food'])
})

test('creates new notes when the same files are imported twice', async () => {
  const { importFiles } = withSetup(useImport).result
  const files = () => [picked('a.md', 'A', 'export/Work/a.md')]

  await importFiles(files(), null)
  await importFiles(files(), null)

  const db = useLocalDatabase()
  expect(await db.notes.count()).toBe(2)
  expect((await db.notebooks.toArray()).filter((notebook) => notebook.name === 'Work')).toHaveLength(1)
})

test('writes batch after batch and reports progress', async () => {
  vi.spyOn(report, 'batches').mockImplementation((items) => items.map((item) => [item]))
  const imports = useImportsStore()
  const writes = vi.spyOn(imports, 'writeBatch')
  const { importFiles } = withSetup(useImport).result

  await importFiles([picked('a.md', 'A'), picked('b.md', 'B'), picked('c.md', 'C')], null)

  expect(writes).toHaveBeenCalledTimes(3)
  expect(imports.report?.notes).toBe(3)
})

test('reports an import that found nothing to read', async () => {
  const { importFiles } = withSetup(useImport).result

  await importFiles([picked('photo.png', 'x')], null)

  expect(useImportsStore().report).toMatchObject({ notes: 0, skipped: [] })
  expect(useImportsStore().busy).toBe(false)
})

test('keeps what was written when a later batch fails', async () => {
  vi.spyOn(report, 'batches').mockImplementation((items) => items.map((item) => [item]))
  const imports = useImportsStore()
  const write = imports.writeBatch
  vi.spyOn(imports, 'writeBatch')
    .mockImplementationOnce(write)
    .mockRejectedValueOnce(new Error('quota exceeded'))
  const { importFiles } = withSetup(useImport).result

  await importFiles([picked('a.md', 'A'), picked('b.md', 'B')], null)

  expect(imports.report).toMatchObject({ notes: 1, failed: 'quota exceeded' })
  expect(await useLocalDatabase().notes.count()).toBe(1)
  expect(imports.busy).toBe(false)
})
