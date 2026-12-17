import { afterEach, beforeEach, expect, test, vi } from 'vitest'
// Loaded first: the test library installs fake-indexeddb before Dexie is used.
import { eventually, startTestLibrary } from '@/test/library'
import { maxAttachmentsBytesPerUser } from '@calepin/shared'
import { TEST_USER_ID } from '@/db/test_database'
import { useLocalDatabase } from '@/db/session'
import { bytesBase64 } from '@/helpers/local_api_attachments'
import { LocalApiError } from '@/helpers/local_api_routes'
import { fakeAttachmentServer, fakeCodec } from '@/test/attachments'
import { useAttachmentsStore } from './attachments'
import { useLibraryStore } from './library'
import { useLocalApiAttachmentsStore } from './local_api_attachments'
import { useNotebooksStore } from './notebooks'
import { useNotesStore } from './notes'

const png = bytesBase64(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]))
const unknownId = '01890a5d-ac96-774b-bcce-b302099a8057'

let noteId: string

beforeEach(async () => {
  await startTestLibrary()
  await useAttachmentsStore().start(TEST_USER_ID, { transport: fakeAttachmentServer(), codec: fakeCodec })
  const notebooks = useNotebooksStore()
  await notebooks.ensureDefault('Inbox')
  await eventually(() => expect(notebooks.defaultNotebook).not.toBeNull())
  noteId = (await useNotesStore().create(notebooks.defaultNotebook?.id ?? '', { title: 'Charts' })).id
})
afterEach(async () => {
  await useAttachmentsStore().stop()
  useLibraryStore().stop()
})

async function refusal(work: () => Promise<unknown>): Promise<LocalApiError> {
  try {
    await work()
  } catch (error) {
    if (error instanceof LocalApiError) return error
  }
  throw new Error('expected a refusal')
}

test('adds an image to a note, resized and queued for upload like a pasted one', async () => {
  const api = useLocalApiAttachmentsStore()

  const added = await api.addAttachment(noteId, { filename: 'chart.png', data: png })

  expect(added.created).toBe(true)
  expect(added.attachment).toMatchObject({
    note_id: noteId,
    filename: 'chart.webp',
    mime_type: 'image/webp',
    size_bytes: 10,
    created: true,
  })
  const stored = await useLocalDatabase().attachments.get(added.attachment.id)
  expect(stored?.note_id).toBe(noteId)
})

test('gives back the attachment already holding the same file', async () => {
  const api = useLocalApiAttachmentsStore()
  const first = await api.addAttachment(noteId, { filename: 'chart.png', data: png })

  const again = await api.addAttachment(noteId, { filename: 'chart.png', data: png })

  expect(again).toMatchObject({ created: false, attachment: { id: first.attachment.id, created: false } })
  expect(await useLocalDatabase().attachments.count()).toBe(1)
})

test('answers 503 when the stored attachment is gone before it can be described', async () => {
  const api = useLocalApiAttachmentsStore()
  vi.spyOn(useAttachmentsStore(), 'attachImage').mockResolvedValue({
    id: unknownId,
    reference: '',
    created: true,
  })

  const error = await refusal(() => api.addAttachment(noteId, { filename: 'a.png', data: png }))

  expect(error).toMatchObject({ status: 503, code: 'app_unavailable' })
})

test('refuses a file that is not an accepted image, storing nothing', async () => {
  const api = useLocalApiAttachmentsStore()

  const error = await refusal(() => api.addAttachment(noteId, { filename: 'a.png', data: btoa('<svg/>') }))

  expect(error).toMatchObject({ status: 415, code: 'unsupported_attachment_type' })
  expect(await useLocalDatabase().attachments.count()).toBe(0)
})

test('refuses a file the account storage cannot hold', async () => {
  const api = useLocalApiAttachmentsStore()
  const first = await api.addAttachment(noteId, { filename: 'a.png', data: png })
  await useLocalDatabase().attachments.update(first.attachment.id, { size_bytes: maxAttachmentsBytesPerUser })
  // Another note: the same file on this one would be given back, not stored.
  const other = await useNotesStore().create(useNotebooksStore().defaultNotebook?.id ?? '', {})

  const error = await refusal(() => api.addAttachment(other.id, { filename: 'b.png', data: png }))

  expect(error).toMatchObject({ status: 413, code: 'attachment_quota_exceeded' })
  expect(await useLocalDatabase().attachments.count()).toBe(1)
})

test('answers 404 for a note this device does not hold, for a list or an addition', async () => {
  const api = useLocalApiAttachmentsStore()

  const listed = await refusal(() => api.listAttachments(unknownId))
  const added = await refusal(() => api.addAttachment(unknownId, { filename: 'a.png', data: png }))

  expect([listed.status, added.status]).toEqual([404, 404])
})

test('lists the attachments of a note, without those of other notes', async () => {
  const api = useLocalApiAttachmentsStore()
  const added = await api.addAttachment(noteId, { filename: 'chart.png', data: png })
  const other = await useNotesStore().create(useNotebooksStore().defaultNotebook?.id ?? '', {})
  await api.addAttachment(other.id, { filename: 'elsewhere.png', data: png })

  const listed = await api.listAttachments(noteId)

  expect(listed.attachments.map((attachment) => attachment.id)).toEqual([added.attachment.id])
  expect(listed.attachments[0]).not.toHaveProperty('upload_state')
})

test('reads an attachment with its file as base64', async () => {
  const api = useLocalApiAttachmentsStore()
  const added = await api.addAttachment(noteId, { filename: 'chart.png', data: png })
  // happy-dom cannot read a Blob back from fake-indexeddb: the stored file is stood in for.
  vi.spyOn(useAttachmentsStore(), 'file').mockResolvedValue(new Blob([new Uint8Array([65, 66, 67])]))

  const read = await api.readAttachment(added.attachment.id)

  expect(read).toMatchObject({ id: added.attachment.id, filename: 'chart.webp', data: 'QUJD' })
})

test('answers 404 for an unknown, deleted or refused attachment', async () => {
  const api = useLocalApiAttachmentsStore()
  const added = await api.addAttachment(noteId, { filename: 'chart.png', data: png })
  await useLocalDatabase().attachments.update(added.attachment.id, { upload_state: 'failed' })

  const refused = await refusal(() => api.readAttachment(added.attachment.id))
  const unknown = await refusal(() => api.readAttachment(unknownId))

  expect([refused.status, unknown.status]).toEqual([404, 404])
})

test('answers 503 for an attachment whose file is neither here nor reachable', async () => {
  const api = useLocalApiAttachmentsStore()
  const added = await api.addAttachment(noteId, { filename: 'chart.png', data: png })
  vi.spyOn(useAttachmentsStore(), 'file').mockResolvedValue(null)

  const error = await refusal(() => api.readAttachment(added.attachment.id))

  expect(error).toMatchObject({ status: 503, code: 'attachment_unavailable' })
})
