import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { TEST_USER_ID } from '@/db/test_database'
import { useLocalDatabase } from '@/db/session'
import { buildImageIndex, type IndexedImage } from '@/helpers/import_images'
import { fakeAttachmentServer, fakeCodec, imageFile } from '@/test/attachments'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { useAttachmentsStore } from '@/stores/attachments'
import { useImportsStore } from '@/stores/imports'
import { useNotesStore } from '@/stores/notes'
import { useImportImages } from './useImportImages'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  await useAttachmentsStore().start(TEST_USER_ID, { transport: fakeAttachmentServer(), codec: fakeCodec })
  useImportsStore().begin()
})
afterEach(async () => {
  vi.restoreAllMocks()
  await useAttachmentsStore().stop()
  await cleanUpLibraryTest()
})

function indexed(
  path: string,
  file: () => Promise<File> = async () => imageFile(path.split('/').at(-1))
): IndexedImage {
  return { path, size: 10, file }
}

async function storedNote(body: string): Promise<string> {
  const notes = useNotesStore()
  const note = await notes.create(inboxId, { title: 'Note' })
  await notes.update(note.id, { body })
  return note.id
}

function finishedReport() {
  const imports = useImportsStore()
  imports.finish()
  return imports.report
}

test('replaces the markers whose image is found by attachments of the note', async () => {
  const noteId = await storedNote('A <!-- image: img/cat.png --> B <!-- image: gone.png -->')
  const { attachNoteImages } = withSetup(useImportImages).result

  await attachNoteImages({
    noteId,
    path: 'export/Work/a.md',
    inline: [],
    index: buildImageIndex([indexed('export/Work/img/cat.png')]),
  })

  const db = useLocalDatabase()
  const [attachment] = await db.attachments.toArray()
  expect(attachment).toMatchObject({ note_id: noteId, filename: 'cat.webp' })
  expect((await db.notes.get(noteId))?.body).toBe(
    `A ![cat](attachment:${attachment?.id}) B <!-- image: gone.png -->`
  )
  expect(finishedReport()).toMatchObject({
    images: 1,
    imageFailures: [{ note: 'export/Work/a.md', name: 'gone.png', reason: 'missing' }],
  })
})

test('attaches inline images from their data', async () => {
  const noteId = await storedNote('<!-- image: inline -->')
  const { attachNoteImages } = withSetup(useImportImages).result

  await attachNoteImages({
    noteId,
    path: 'a.md',
    inline: [`data:image/png;base64,${btoa('png')}`],
    index: buildImageIndex([]),
  })

  expect((await useLocalDatabase().notes.get(noteId))?.body).toMatch(
    /^!\[image\]\(attachment:[0-9a-f-]{36}\)$/
  )
  expect(finishedReport()).toMatchObject({ images: 1, imageFailures: [] })
})

test('keeps the marker of an image that is refused or cannot be read, with the reason', async () => {
  const body = '<!-- image: a.svg --> <!-- image: broken.png --> <!-- image: inline -->'
  const noteId = await storedNote(body)
  const { attachNoteImages } = withSetup(useImportImages).result

  await attachNoteImages({
    noteId,
    path: 'a.md',
    inline: ['data:image/png;base64,***'],
    index: buildImageIndex([
      indexed('a.svg', async () => imageFile('a.svg', 'image/svg+xml')),
      indexed('broken.png', () => Promise.reject(new Error('gone'))),
    ]),
  })

  const db = useLocalDatabase()
  expect((await db.notes.get(noteId))?.body).toBe(body)
  expect(await db.attachments.count()).toBe(0)
  expect(finishedReport()?.imageFailures).toEqual([
    { note: 'a.md', name: 'a.svg', reason: 'unsupported' },
    { note: 'a.md', name: 'broken.png', reason: 'unreadable' },
    { note: 'a.md', name: 'inline', reason: 'unreadable' },
  ])
})

test('does nothing for a note without markers, or run a second time', async () => {
  const noteId = await storedNote('<!-- image: cat.png -->')
  const images = { noteId, path: 'a.md', inline: [], index: buildImageIndex([indexed('cat.png')]) }
  const { attachNoteImages } = withSetup(useImportImages).result

  await attachNoteImages(images)
  const body = (await useLocalDatabase().notes.get(noteId))?.body
  await attachNoteImages(images)
  await attachNoteImages({ ...images, noteId: 'missing' })

  const db = useLocalDatabase()
  expect((await db.notes.get(noteId))?.body).toBe(body)
  expect(await db.attachments.count()).toBe(1)
  expect(finishedReport()).toMatchObject({ images: 1, imageFailures: [] })
})

test('removes an image stored for a marker that left the note meanwhile', async () => {
  const noteId = await storedNote('<!-- image: cat.png -->')
  const notes = useNotesStore()
  const index = buildImageIndex([
    indexed('cat.png', async () => {
      await notes.update(noteId, { body: 'rewritten' })
      return imageFile('cat.png')
    }),
  ])
  const { attachNoteImages } = withSetup(useImportImages).result

  await attachNoteImages({ noteId, path: 'a.md', inline: [], index })

  const db = useLocalDatabase()
  expect((await db.notes.get(noteId))?.body).toBe('rewritten')
  expect(await db.attachments.count()).toBe(0)
  expect(finishedReport()?.imageFailures).toEqual([{ note: 'a.md', name: 'cat.png', reason: 'storage' }])
})

test('reports the storage as unavailable when attachments are not running', async () => {
  await useAttachmentsStore().stop()
  const noteId = await storedNote('<!-- image: cat.png -->')
  const { attachNoteImages } = withSetup(useImportImages).result

  await attachNoteImages({ noteId, path: 'a.md', inline: [], index: buildImageIndex([indexed('cat.png')]) })

  expect(finishedReport()?.imageFailures).toEqual([{ note: 'a.md', name: 'cat.png', reason: 'storage' }])
})
