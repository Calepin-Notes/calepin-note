import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { maxAttachmentsBytesPerUser } from '@calepin/shared'
import { ApiError } from '@/api/errors'
import { freshTestDatabase, closeTestDatabase, TEST_USER_ID } from '@/db/test_database'
import { useLocalDatabase } from '@/db/session'
import { eventually } from '@/test/library'
import { noticeOf } from '@/test/notices'
import { fakeAttachmentServer, fakeCodec, imageFile, type FakeAttachmentServer } from '@/test/attachments'
import { useAttachmentsStore } from './attachments'

// fake-indexeddb under happy-dom hands back a plain object for a Blob: the conversion itself is tested in data_uri.spec.ts.
vi.mock('@/helpers/data_uri', () => ({ blobToDataUri: vi.fn(async () => 'data:image/png;base64,QQ==') }))

let server: FakeAttachmentServer
const notice = () => noticeOf('attachment')

beforeEach(async () => {
  setActivePinia(createPinia())
  await freshTestDatabase()
  server = fakeAttachmentServer()
  let counter = 0
  vi.stubGlobal(
    'URL',
    Object.assign(URL, {
      createObjectURL: vi.fn(() => `blob:fake-${(counter += 1)}`),
      revokeObjectURL: vi.fn(),
    })
  )
})
afterEach(async () => {
  await useAttachmentsStore().stop()
  closeTestDatabase()
  vi.unstubAllGlobals()
})

async function started() {
  const store = useAttachmentsStore()
  await store.start(TEST_USER_ID, { transport: server, codec: fakeCodec })
  return store
}

test('adds image files and returns their Markdown references', async () => {
  const store = await started()

  const references = await store.addImages('n1', [imageFile('cat.png'), imageFile('dog.png')])

  expect(references).toHaveLength(2)
  expect(references[0]).toMatch(/^!\[cat\]\(attachment:[0-9a-f-]{36}\)$/)
  expect(references[1]).toMatch(/^!\[dog\]\(attachment:[0-9a-f-]{36}\)$/)
  expect(await useLocalDatabase().attachments.count()).toBe(2)
})

test('uploads what it added, once the queue runs', async () => {
  const store = await started()

  await store.addImages('n1', [imageFile('cat.png')])

  await eventually(() => expect(server.uploads).toHaveLength(1))
  await eventually(() => expect(store.pendingCount).toBe(0))
})

test('keeps adding the other files when one is refused, and says why', async () => {
  const store = await started()

  const references = await store.addImages('n1', [
    imageFile('notes.pdf', 'application/pdf'),
    imageFile('ok.png'),
  ])

  expect(references).toHaveLength(1)
  expect(notice()).toMatchObject({ text: 'notes.pdf is not an image.', tone: 'error', duration: null })
})

test('adds nothing before it is started', async () => {
  const store = useAttachmentsStore()

  expect(await store.addImages('n1', [imageFile('a.png'), imageFile('b.png')])).toEqual([])
  expect(notice()?.text).toBe('a.png could not be saved on this device.')
})

test('attaches one image and gives its id and reference, without a notice', async () => {
  const store = await started()

  const attached = await store.attachImage('n1', imageFile('cat.png'))

  if (!('id' in attached)) throw new Error('Expected an attachment')
  expect(attached.reference).toBe(`![cat](attachment:${attached.id})`)
  expect(await useLocalDatabase().attachments.get(attached.id)).toMatchObject({
    note_id: 'n1',
    upload_state: 'pending',
  })
  expect(notice()).toBeUndefined()
})

test('gives the reason one image was refused, without a notice', async () => {
  const store = await started()

  expect(await store.attachImage('n1', imageFile('notes.pdf', 'application/pdf'))).toEqual({
    reason: 'not_image',
  })
  expect(await store.attachImage('n1', imageFile('a.svg', 'image/svg+xml'))).toEqual({
    reason: 'unsupported',
  })
  expect(notice()).toBeUndefined()
})

test('refuses one image past the quota of the account when asked to check it', async () => {
  const store = await started()
  const first = await store.attachImage('n1', imageFile())
  if (!('id' in first)) throw new Error('Expected an attachment')
  await useLocalDatabase().attachments.update(first.id, { size_bytes: maxAttachmentsBytesPerUser })

  expect(await store.attachImage('n1', imageFile(), { withinQuota: true })).toEqual({ reason: 'quota' })
  expect(await store.attachImage('n1', imageFile())).toHaveProperty('id')
})

test('says the storage is unavailable for one image before it is started', async () => {
  expect(await useAttachmentsStore().attachImage('n1', imageFile())).toEqual({ reason: 'storage' })
})

async function withRefusedImage() {
  await useLocalDatabase().notes.put({ id: 'n1', title: 'Trip', body: '', deleted_at: null } as never)
  server.uploadErrors.push(new ApiError(413, 'E_ATTACHMENT_QUOTA_EXCEEDED'))
  const store = await started()
  const [reference] = await store.addImages('n1', [imageFile('cat.png')])
  await useLocalDatabase().notes.update('n1', { body: reference })
  await eventually(() => expect(store.failedUploads).toHaveLength(1))
  return store
}

test('lists the images the server refused, with the title of their note', async () => {
  const store = await withRefusedImage()

  expect(store.failedUploads).toEqual([
    { id: expect.any(String), filename: expect.stringContaining('cat'), noteTitle: 'Trip' },
  ])
  expect(store.pendingCount).toBe(0)
})

test('forgets a refused image taken out of the text, until the edit is undone', async () => {
  const store = await withRefusedImage()
  const { notes } = useLocalDatabase()
  const body = (await notes.get('n1'))?.body ?? ''

  await notes.update('n1', { body: '' })
  await eventually(() => expect(store.failedUploads).toEqual([]))

  await notes.update('n1', { body })
  await eventually(() => expect(store.failedUploads).toHaveLength(1))
})

test.each(['notes', 'templates'] as const)('keeps a refused image moved to the %s', async (table) => {
  const store = await withRefusedImage()
  const db = useLocalDatabase()
  const body = (await db.notes.get('n1'))?.body ?? ''

  await db.table(table).put({ id: 'other', title: 'Other', name: 'Other', body, deleted_at: null })
  await db.notes.update('n1', { body: '', title: 'Trip, edited' })

  await eventually(() => expect(store.failedUploads[0]?.noteTitle).toBe('Trip, edited'))
})

test('sends the refused images again on demand', async () => {
  const store = await withRefusedImage()

  await store.retryFailed()

  await eventually(() => expect(server.uploads).toHaveLength(1))
  await eventually(() => expect(store.failedUploads).toEqual([]))
})

test('lists an image again when the server refuses it once more', async () => {
  const store = await withRefusedImage()
  server.uploadErrors.push(new ApiError(413, 'E_ATTACHMENT_QUOTA_EXCEEDED'))

  await store.retryFailed()

  await eventually(() => expect(server.upload).toHaveBeenCalledTimes(2))
  await eventually(() => expect(store.failedUploads).toHaveLength(1))
})

test('gives an object URL for a stored file, the same one each time', async () => {
  const store = await started()
  const [reference] = await store.addImages('n1', [imageFile()])
  const id = /attachment:(.*)\)/.exec(reference ?? '')?.[1] ?? ''

  const first = await store.objectUrl(id)

  expect(first).toMatch(/^blob:fake-/)
  expect(await store.objectUrl(id)).toBe(first)
  expect(store.cachedObjectUrl(id)).toBe(first)
})

test('downloads the file of another device on first display', async () => {
  server.files.set('remote', new Blob(['x'], { type: 'image/png' }))
  const store = await started()

  expect(await store.objectUrl('remote')).toMatch(/^blob:fake-/)
  expect(server.download).toHaveBeenCalledWith('remote')
})

test('has no URL for a file it cannot reach, and tries again later', async () => {
  const store = await started()

  expect(await store.objectUrl('late')).toBeNull()
  expect(store.cachedObjectUrl('late')).toBeNull()
  server.files.set('late', new Blob(['x'], { type: 'image/png' }))

  expect(await store.objectUrl('late')).toMatch(/^blob:fake-/)
})

test('removes the file here and deletes it on the server', async () => {
  const store = await started()
  const [reference] = await store.addImages('n1', [imageFile()])
  const id = /attachment:(.*)\)/.exec(reference ?? '')?.[1] ?? ''
  await eventually(() => expect(server.files.has(id)).toBe(true))
  await store.objectUrl(id)

  await store.remove(id)

  expect(await useLocalDatabase().attachments.get(id)).toBeUndefined()
  expect(store.cachedObjectUrl(id)).toBeNull()
  await eventually(() => expect(server.remove).toHaveBeenCalledWith(id))
})

test('gives the file as a data URI for exports', async () => {
  const store = await started()
  const [reference] = await store.addImages('n1', [imageFile('a.png', 'image/png', 'abc')])
  const id = /attachment:(.*)\)/.exec(reference ?? '')?.[1] ?? ''

  const uri = await store.dataUri(id)

  expect(uri).toBe('data:image/png;base64,QQ==')
  expect(await store.dataUri('nothing')).toBeNull()
})

test('gives the stored file, or null for an attachment it cannot reach', async () => {
  const store = await started()
  const [reference] = await store.addImages('n1', [imageFile('a.png')])
  const id = /attachment:(.*)\)/.exec(reference ?? '')?.[1] ?? ''

  expect(await store.file(id)).not.toBeNull()
  expect(await store.file('nothing')).toBeNull()
})

test('says whether an attached image was stored or the same one reused', async () => {
  const store = await started()

  const first = await store.attachImage('n1', imageFile('a.png'), { reuseSame: true })
  const again = await store.attachImage('n1', imageFile('a.png'), { reuseSame: true })

  expect(first).toMatchObject({ created: true })
  expect(again).toMatchObject({ created: false, id: 'id' in first ? first.id : '' })
})

test('stop frees the object URLs and the counters', async () => {
  const store = await started()
  const [reference] = await store.addImages('n1', [imageFile()])
  await store.objectUrl(/attachment:(.*)\)/.exec(reference ?? '')?.[1] ?? '')

  await store.stop()

  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1)
  expect(store.pendingCount).toBe(0)
})

async function storedId(store: ReturnType<typeof useAttachmentsStore>): Promise<string> {
  const [reference] = await store.addImages('n1', [imageFile()])
  return /attachment:(.*)\)/.exec(reference ?? '')?.[1] ?? ''
}

test('revokes an object URL only when the last preview showing it is gone', async () => {
  const store = await started()
  const id = await storedId(store)
  const url = await store.objectUrl(id)
  store.retain(id)
  store.retain(id)

  store.release(id)
  expect(URL.revokeObjectURL).not.toHaveBeenCalled()
  expect(store.cachedObjectUrl(id)).toBe(url)
  store.release(id)

  await eventually(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith(url))
  expect(store.cachedObjectUrl(id)).toBeNull()
})

test('evicts the object URLs of files deleted elsewhere', async () => {
  const store = await started()
  const id = await storedId(store)
  const url = await store.objectUrl(id)

  store.evict([id, 'unknown'])

  await eventually(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith(url))
  expect(store.cachedObjectUrl(id)).toBeNull()
})

test('says the file could not be saved when the device storage is full', async () => {
  const store = await started()
  vi.spyOn(useLocalDatabase().attachment_blobs, 'put').mockRejectedValue(
    new DOMException('full', 'QuotaExceededError')
  )

  const references = await store.addImages('n1', [imageFile('big.png')])

  expect(references).toEqual([])
  expect(notice()?.text).toBe('big.png could not be saved on this device.')
})

test('does not export a file whose type the server would not accept', async () => {
  const store = await started()
  await useLocalDatabase().attachment_blobs.put({ id: 'odd', blob: new Blob(['x'], { type: 'text/html' }) })

  expect(await store.dataUri('odd')).toBeNull()
})

test('says the image could not be stored when the library is not started', async () => {
  const store = useAttachmentsStore()

  const references = await store.addImages('n1', [imageFile('cat.png')])

  expect(references).toEqual([])
  expect(notice()?.text).toBe('cat.png could not be saved on this device.')
})

test('reads the files of an export from the device first, then from the server', async () => {
  const store = await started()
  await store.addImages('n1', [imageFile('cat.png')])
  const id = (await useLocalDatabase().attachments.toCollection().first())?.id ?? ''
  // fake-indexeddb loses the methods of a Blob: a stand-in for the stored one.
  const stored = new Blob(['cat'], { type: 'image/webp' })
  vi.spyOn(useLocalDatabase().attachment_blobs, 'get').mockImplementation(((key: string) =>
    Promise.resolve(key === id ? { id, blob: stored } : undefined)) as never)
  server.files.set('elsewhere', new Blob(['dog'], { type: 'image/png' }))

  const files = await store.archiveFiles([id, 'elsewhere', 'unknown'])

  expect([...files.keys()]).toEqual([id, 'elsewhere'])
  expect(files.get(id)?.filename).toBe('cat.webp')
  expect(files.get('elsewhere')?.filename).toBe('image.png')
  expect(server.download).not.toHaveBeenCalledWith(id)
})
