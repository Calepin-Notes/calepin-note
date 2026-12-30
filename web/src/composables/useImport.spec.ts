import { strToU8, zipSync } from 'fflate'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { noteMarkdown } from '@calepin/shared'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { fakeAttachmentServer, fakeCodec, imageFile } from '@/test/attachments'
import { TEST_USER_ID } from '@/db/test_database'
import appleNote from '../../../scripts/fixtures/apple-note.html?raw'
import { useAttachmentsStore } from '@/stores/attachments'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useLocalDatabase } from '@/db/session'
import * as report from '@/helpers/import_report'
import { useImportsStore } from '@/stores/imports'
import { useImport } from './useImport'

beforeEach(startLibraryWithInbox)
afterEach(async () => {
  vi.restoreAllMocks()
  await useAttachmentsStore().stop()
  await cleanUpLibraryTest()
})

async function startAttachments() {
  const server = fakeAttachmentServer()
  await useAttachmentsStore().start(TEST_USER_ID, { transport: server, codec: fakeCodec })
  return server
}

function pickedImage(folderPath: string, type = 'image/png'): File {
  const file = imageFile(folderPath.split('/').at(-1), type)
  Object.defineProperty(file, 'webkitRelativePath', { value: folderPath })
  return file
}

const reference = (alt: string) => new RegExp(`!\\[${alt}\\]\\(attachment:[0-9a-f-]{36}\\)`)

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
    kind: 'import',
    notebooks: 3,
    notes: 2,
    tags: 0,
    images: 0,
    imageFailures: [{ note: 'export/Home/Pie.html', name: 'pie.png', reason: 'missing' }],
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

test('imports the images found next to the notes as their attachments', async () => {
  const server = await startAttachments()
  const { importFiles } = withSetup(useImport).result

  await importFiles(
    [
      picked('trip.md', '# Trip\n\n![Map](img/My%20map.png)\n\n![](../shared.jpg)', 'export/Travel/trip.md'),
      pickedImage('export/Travel/img/My map.png'),
      pickedImage('export/shared.jpg', 'image/jpeg'),
      pickedImage('export/unused.png'),
    ],
    null
  )

  const db = useLocalDatabase()
  const [note] = await db.notes.toArray()
  expect(note?.body).toMatch(
    /^!\[Map\]\(attachment:[0-9a-f-]{36}\)\n\n!\[shared\]\(attachment:[0-9a-f-]{36}\)$/
  )
  expect(note?.updated_at).toBe('2024-01-02T00:00:00.000Z')
  const attachments = await db.attachments.toArray()
  expect(attachments.map((item) => [item.note_id, item.filename]).toSorted()).toEqual([
    [note?.id, 'My map.webp'],
    [note?.id, 'shared.webp'],
  ])
  expect(useImportsStore().report).toMatchObject({ notes: 1, images: 2, imageFailures: [], skipped: [] })
  // Queued: they leave once the sync has sent the note.
  expect(attachments.map((item) => item.upload_state)).toEqual(['pending', 'pending'])
  expect(server.uploads).toEqual([])
})

test('imports inline data images and the images of an archive', async () => {
  await startAttachments()
  const zip = zipSync({
    'Home/Pie.md': strToU8('![pie](pie.png)'),
    'Home/pie.png': strToU8('png'),
  })
  const html = `<title>Scan</title><p>Seen <img src="data:image/png;base64,${btoa('png')}"></p>`
  const { importFiles } = withSetup(useImport).result

  await importFiles([picked('export.zip', zip as Uint8Array<ArrayBuffer>), picked('Scan.html', html)], null)

  const notes = await useLocalDatabase().notes.toArray()
  const bodies = new Map(notes.map((note) => [note.title, note.body]))
  expect(bodies.get('Pie')).toMatch(reference('pie'))
  expect(bodies.get('Scan')).toMatch(reference('image'))
  expect(useImportsStore().report).toMatchObject({ notes: 2, images: 2, imageFailures: [] })
})

test('imports the images the Apple Notes export script saves next to a note', async () => {
  await startAttachments()
  const folder = 'notes-export/Recettes'
  const { importFiles } = withSetup(useImport).result

  await importFiles(
    [
      picked('Tarte aux pommes & poires.html', appleNote, `${folder}/Tarte aux pommes & poires.html`),
      pickedImage(`${folder}/Tarte aux pommes & poires.assets/image-1.png`),
      pickedImage(`${folder}/Tarte aux pommes & poires.assets/image-2.jpg`, 'image/jpeg'),
    ],
    null
  )

  const [note] = await useLocalDatabase().notes.toArray()
  expect(note?.body).toMatch(reference('image-1'))
  expect(note?.body).toMatch(reference('image-2'))
  expect(note?.body).not.toContain('<!-- image:')
  expect(useImportsStore().report).toMatchObject({ images: 2, imageFailures: [] })
})

test('keeps the marker of an image that cannot be imported and still imports the notes', async () => {
  await startAttachments()
  const { importFiles } = withSetup(useImport).result

  await importFiles(
    [
      picked('a.md', '![](draw.svg) ![](gone.png) ![web](https://example.test/a.png)', 'export/a.md'),
      pickedImage('export/draw.svg', 'image/svg+xml'),
      picked('b.md', 'B', 'export/b.md'),
    ],
    null
  )

  const db = useLocalDatabase()
  const bodies = (await db.notes.toArray()).map((note) => note.body).toSorted()
  expect(bodies).toEqual([
    '<!-- image: draw.svg --> <!-- image: gone.png --> ![web](https://example.test/a.png)',
    'B',
  ])
  expect(await db.attachments.count()).toBe(0)
  expect(useImportsStore().report).toMatchObject({
    notes: 2,
    images: 0,
    imageFailures: [
      { note: 'export/a.md', name: 'draw.svg', reason: 'unsupported' },
      { note: 'export/a.md', name: 'gone.png', reason: 'missing' },
    ],
  })
  expect(useImportsStore().report?.failed).toBeUndefined()
})

test('re-attaches images to notes imported without them, creating no note', async () => {
  await startAttachments()
  const work = await useNotebooksStore().create({ name: 'Target', parentId: null })
  const note = () => picked('trip.md', '# Trip\n\n![](map.png) ![](gone.png)', 'export/Travel/trip.md')
  const { importFiles, reattachImages } = withSetup(useImport).result
  await importFiles([note()], work.id)
  await importFiles([note()], work.id)

  await reattachImages([note(), pickedImage('export/Travel/map.png')], work.id)

  const db = useLocalDatabase()
  const notes = await db.notes.toArray()
  expect(notes).toHaveLength(2)
  expect(
    notes.every((item) => /^!\[map\]\(attachment:[0-9a-f-]{36}\) <!-- image: gone.png -->$/.test(item.body))
  ).toBe(true)
  expect(await db.attachments.count()).toBe(2)
  expect(useImportsStore().report).toMatchObject({
    kind: 'reattach',
    notes: 0,
    images: 2,
    imageFailures: [
      { note: 'export/Travel/trip.md', name: 'gone.png', reason: 'missing' },
      { note: 'export/Travel/trip.md', name: 'gone.png', reason: 'missing' },
    ],
  })
})

test('re-attaches images to a note renamed and moved since the import', async () => {
  await startAttachments()
  const other = await useNotebooksStore().create({ name: 'Elsewhere', parentId: null })
  const file = () => picked('trip.md', '# Trip\n\n![The map](map.png)', 'export/Travel/trip.md')
  const { importFiles, reattachImages } = withSetup(useImport).result
  await importFiles([file()], null)
  const db = useLocalDatabase()
  const id = (await db.notes.toArray())[0]?.id ?? ''
  await useNotesStore().update(id, { title: 'Holidays', notebook_id: other.id })

  await reattachImages([file(), pickedImage('export/Travel/map.png')], null)

  expect((await db.notes.get(id))?.body).toMatch(reference('The map'))
  expect(useImportsStore().report).toMatchObject({ kind: 'reattach', images: 1, imageFailures: [] })
})

test('brings back the images of an archive whose notes kept their attachment references', async () => {
  await startAttachments()
  const id = '01a2c4c1-b368-70f8-8000-0123456789ab'
  const zip = zipSync({
    'Home/Pie.md': strToU8(`![w:320 My pie](attachment:${id})`),
    [`attachments/${id}/photo.webp`]: strToU8('webp'),
  })
  const { importFiles } = withSetup(useImport).result

  await importFiles([picked('export.zip', zip as Uint8Array<ArrayBuffer>)], null)

  const [note] = await useLocalDatabase().notes.toArray()
  expect(note?.body).toMatch(reference('w:320 My pie'))
  expect(note?.body).not.toContain(id)
  expect(useImportsStore().report).toMatchObject({ notes: 1, images: 1, imageFailures: [] })
})

test('copies the image the account still has for a note exported alone', async () => {
  await startAttachments()
  const { importFiles } = withSetup(useImport).result
  await importFiles([picked('a.md', '![cat](cat.png)', 'x/a.md'), pickedImage('x/cat.png')], null)
  const db = useLocalDatabase()
  const [original] = await db.notes.toArray()
  const unknown = '![gone](attachment:01a2c4c1-b368-70f8-8000-000000000000)'

  await importFiles([picked('copy.md', `${original?.body} ${unknown}`)], null)

  const copy = (await db.notes.toArray()).find((note) => note.title === 'copy')
  expect(copy?.body).toMatch(reference('cat'))
  expect(copy?.body).toContain('<!-- image: attachment:01a2c4c1')
  expect(
    await db.attachments
      .where('note_id')
      .equals(copy?.id ?? '')
      .toArray()
  ).toHaveLength(1)
  expect(useImportsStore().report).toMatchObject({ images: 1, imageFailures: [{ reason: 'missing' }] })
})

test('changes nothing when images are re-attached a second time', async () => {
  await startAttachments()
  const files = () => [picked('trip.md', '![](map.png)', 'export/trip.md'), pickedImage('export/map.png')]
  const { importFiles, reattachImages } = withSetup(useImport).result
  await importFiles([files()[0] as File], null)
  await reattachImages(files(), null)
  const db = useLocalDatabase()
  const before = (await db.notes.toArray()).map((note) => note.body)

  await reattachImages(files(), null)

  expect((await db.notes.toArray()).map((note) => note.body)).toEqual(before)
  expect(await db.attachments.count()).toBe(1)
  expect(useImportsStore().report).toMatchObject({ kind: 'reattach', images: 0, imageFailures: [] })
})

test('reports the images of a file whose note is not found when re-attaching', async () => {
  await startAttachments()
  const { reattachImages } = withSetup(useImport).result

  await reattachImages(
    [picked('never.md', '![](map.png)', 'export/never.md'), pickedImage('export/map.png')],
    null
  )

  expect(await useLocalDatabase().notes.count()).toBe(0)
  expect(useImportsStore().report).toMatchObject({
    kind: 'reattach',
    images: 0,
    imageFailures: [{ note: 'export/never.md', name: 'map.png', reason: 'note_missing' }],
  })
})

test('lets the browser breathe between two slow files (issue #78)', async () => {
  // Every look at the clock finds the time of a slow file gone.
  let clock = 0
  vi.spyOn(performance, 'now').mockImplementation(() => (clock += 100))
  const pauses = vi.spyOn(globalThis, 'MessageChannel')
  const { importFiles } = withSetup(useImport).result
  const files = Object.fromEntries(
    ['a.html', 'b.html', 'c.html'].map((name) => [name, strToU8('<title>Note</title><p>Text</p>')])
  )

  await importFiles([new File([zipSync(files)], 'notes.zip')], null)

  expect(useImportsStore().report?.notes).toBe(3)
  expect(pauses.mock.calls.length).toBeGreaterThanOrEqual(3)
})
