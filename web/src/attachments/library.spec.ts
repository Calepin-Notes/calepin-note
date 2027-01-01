// @vitest-environment node
// node: fake-indexeddb only keeps a real Blob through its structured clone with Node's own Blob.
import { afterEach, beforeEach, expect, test, vi, type Mock } from 'vitest'
import { freshTestDatabase, closeTestDatabase, TEST_USER_ID } from '@/db/test_database'
import type { LocalDatabase } from '@/db/database'
import { ImageRejectedError } from '@/helpers/image_processing'
import { sha256Hex } from '@/helpers/sha256'
import { fakeAttachmentServer, fakeCodec, imageFile, type FakeAttachmentServer } from '@/test/attachments'
import { maxAttachmentsBytesPerUser } from '@calepin/shared'
import { AttachmentLibrary, AttachmentQuotaError } from './library'

let db: LocalDatabase
let server: FakeAttachmentServer
let onChange: Mock<() => void>
let library: AttachmentLibrary

beforeEach(async () => {
  db = await freshTestDatabase()
  server = fakeAttachmentServer()
  onChange = vi.fn<() => void>()
  library = new AttachmentLibrary({
    db,
    userId: TEST_USER_ID,
    transport: server,
    codec: fakeCodec,
    onChange,
    now: () => '2026-12-10T10:00:00.000Z',
    newId: () => '0190c0de-0000-7000-8000-0000000000aa',
  })
})
afterEach(() => closeTestDatabase())

const noteId = '0190c0de-0000-7000-8000-0000000000bb'

test('stores the file and its metadata locally, pending upload', async () => {
  const file = imageFile('Holiday.png')

  const added = await library.add(noteId, file)

  expect(added).toEqual({ id: '0190c0de-0000-7000-8000-0000000000aa', alt: 'Holiday', created: true })
  expect(await db.attachments.get(added.id)).toEqual({
    id: added.id,
    user_id: TEST_USER_ID,
    revision: 0,
    sync_seq: 0,
    created_at: '2026-12-10T10:00:00.000Z',
    updated_at: '2026-12-10T10:00:00.000Z',
    deleted_at: null,
    note_id: noteId,
    filename: 'Holiday.webp',
    mime_type: 'image/webp',
    size_bytes: 10,
    sha256: await sha256Hex((await db.attachment_blobs.get(added.id))?.blob as Blob),
    upload_state: 'pending',
  })
  expect((await db.attachment_blobs.get(added.id))?.blob.size).toBe(10)
  expect(onChange).toHaveBeenCalledTimes(1)
})

function libraryWithFreshIds(): AttachmentLibrary {
  let counter = 0
  return new AttachmentLibrary({
    db,
    userId: TEST_USER_ID,
    transport: server,
    codec: fakeCodec,
    newId: () => `0190c0de-0000-7000-8000-00000000000${(counter += 1)}`,
  })
}

test('gives back the note attachment holding the same file when asked to reuse it', async () => {
  const fresh = libraryWithFreshIds()
  const first = await fresh.add(noteId, imageFile('cat.png'))

  const again = await fresh.add(noteId, imageFile('kitten.png'), { reuseSame: true })

  expect(again).toEqual({ id: first.id, alt: 'kitten', created: false })
  expect(await db.attachments.count()).toBe(1)
})

test('stores the file once when two identical additions asking to reuse it run together', async () => {
  const fresh = libraryWithFreshIds()

  const [first, second] = await Promise.all([
    fresh.add(noteId, imageFile('cat.png'), { reuseSame: true }),
    fresh.add(noteId, imageFile('cat.png'), { reuseSame: true }),
  ])

  expect(await db.attachments.count()).toBe(1)
  expect(await db.attachment_blobs.count()).toBe(1)
  expect(second.id).toBe(first.id)
  expect([first.created, second.created].sort()).toEqual([false, true])
})

test('stores the same file again on another note, or without the reuse option', async () => {
  const fresh = libraryWithFreshIds()
  await fresh.add(noteId, imageFile('cat.png'))

  const elsewhere = await fresh.add('0190c0de-0000-7000-8000-0000000000cc', imageFile('cat.png'), {
    reuseSame: true,
  })
  const twice = await fresh.add(noteId, imageFile('cat.png'))

  expect([elsewhere.created, twice.created]).toEqual([true, true])
  expect(await db.attachments.count()).toBe(3)
})

test('does not reuse an attachment the server refused for good', async () => {
  const fresh = libraryWithFreshIds()
  const first = await fresh.add(noteId, imageFile('cat.png'))
  await db.attachments.update(first.id, { upload_state: 'failed' })

  const again = await fresh.add(noteId, imageFile('cat.png'), { reuseSame: true })

  expect(again.created).toBe(true)
  expect(again.id).not.toBe(first.id)
})

test('stores nothing for a file that is not an image', async () => {
  const error = await library.add(noteId, imageFile('notes.pdf', 'application/pdf')).catch((e: unknown) => e)

  expect(error).toBeInstanceOf(ImageRejectedError)
  expect(await db.attachments.count()).toBe(0)
  expect(await db.attachment_blobs.count()).toBe(0)
  expect(onChange).not.toHaveBeenCalled()
})

async function fillAccount(sizeBytes: number, overrides: object = {}): Promise<void> {
  const { id } = await library.add(noteId, imageFile('first.png'))
  await db.attachments.update(id, { id, size_bytes: sizeBytes, ...overrides })
}

test('refuses a file past the quota of the account when asked to check it', async () => {
  await fillAccount(maxAttachmentsBytesPerUser - 5)
  library = new AttachmentLibrary({ db, userId: TEST_USER_ID, transport: server, codec: fakeCodec, onChange })
  onChange.mockClear()

  const error = await library.add(noteId, imageFile(), { withinQuota: true }).catch((e: unknown) => e)

  expect(error).toBeInstanceOf(AttachmentQuotaError)
  expect(await db.attachments.count()).toBe(1)
  expect(onChange).not.toHaveBeenCalled()
})

test('lets only one of two additions sent together fill the last room of the quota', async () => {
  await fillAccount(maxAttachmentsBytesPerUser - 15)
  const fresh = libraryWithFreshIds()

  const results = await Promise.allSettled([
    fresh.add(noteId, imageFile('one.png'), { withinQuota: true }),
    fresh.add(noteId, imageFile('two.png'), { withinQuota: true }),
  ])

  expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected'])
  expect(results.find((result) => result.status === 'rejected')?.reason).toBeInstanceOf(AttachmentQuotaError)
  expect(await db.attachments.count()).toBe(2)
  expect(await db.attachment_blobs.count()).toBe(2)
})

test('does not check the quota unless asked, and does not count refused or deleted files', async () => {
  library = new AttachmentLibrary({ db, userId: TEST_USER_ID, transport: server, codec: fakeCodec, onChange })
  await fillAccount(maxAttachmentsBytesPerUser - 5)

  await library.add(noteId, imageFile())
  expect(await db.attachments.count()).toBe(2)

  await db.attachments.toCollection().modify({ upload_state: 'failed' })
  await library.add(noteId, imageFile(), { withinQuota: true })
  expect(await db.attachments.count()).toBe(3)
})

test('stores the re-encoded WebP of a type the server does not accept', async () => {
  const added = await library.add(noteId, imageFile('scan.bmp', 'image/bmp'))

  expect(await db.attachments.get(added.id)).toMatchObject({
    filename: 'scan.webp',
    mime_type: 'image/webp',
    size_bytes: 10,
  })
})

test('deletes locally at once and queues the server deletion', async () => {
  const { id } = await library.add(noteId, imageFile())

  await library.remove(id)

  expect(await db.attachments.get(id)).toBeUndefined()
  expect(await db.attachment_blobs.get(id)).toBeUndefined()
  expect(await db.attachment_deletions.toArray()).toEqual([{ id }])
  expect(onChange).toHaveBeenCalledTimes(2)
})

test('returns the cached file without calling the server', async () => {
  const { id } = await library.add(noteId, imageFile())

  expect(await library.blob(id)).toBeInstanceOf(Blob)
  expect(server.download).not.toHaveBeenCalled()
})

test('downloads a missing file once and caches it', async () => {
  server.files.set('remote', new Blob(['remote-bytes'], { type: 'image/png' }))

  const [first, second] = await Promise.all([library.blob('remote'), library.blob('remote')])

  expect(server.download).toHaveBeenCalledTimes(1)
  expect(first).toBe(second)
  expect(await db.attachment_blobs.get('remote')).toBeDefined()
  await library.blob('remote')
  expect(server.download).toHaveBeenCalledTimes(1)
})

test('has no file when offline or unknown, and tries again next time', async () => {
  expect(await library.blob('unknown')).toBeNull()
  server.files.set('unknown', new Blob(['x'], { type: 'image/png' }))

  expect(await library.blob('unknown')).not.toBeNull()
})

test('does not download an attachment deleted on this device', async () => {
  server.files.set('gone', new Blob(['x'], { type: 'image/png' }))
  await db.attachment_deletions.put({ id: 'gone' })

  expect(await library.blob('gone')).toBeNull()
  expect(server.download).not.toHaveBeenCalled()
})

test('does not download an attachment whose tombstone was pulled', async () => {
  const { id } = await library.add(noteId, imageFile())
  await db.attachment_blobs.delete(id)
  await db.attachments.update(id, { deleted_at: '2026-12-10T11:00:00.000Z' })
  server.files.set(id, new Blob(['x'], { type: 'image/png' }))

  expect(await library.blob(id)).toBeNull()
  expect(await library.blob(id)).toBeNull()
  expect(server.download).not.toHaveBeenCalled()
  expect(await db.attachment_blobs.get(id)).toBeUndefined()
})

test('follows the limits of the plan, read at each addition', async () => {
  let limits = { maxFileBytes: 1024, storageQuotaBytes: 15 }
  library = new AttachmentLibrary({
    db,
    userId: TEST_USER_ID,
    transport: server,
    codec: fakeCodec,
    limits: () => limits,
  })
  await library.add(noteId, imageFile('one.png'), { withinQuota: true })

  const refused = await library
    .add(noteId, imageFile('two.png'), { withinQuota: true })
    .catch((e: unknown) => e)
  limits = { ...limits, storageQuotaBytes: 30 }
  await library.add(noteId, imageFile('three.png'), { withinQuota: true })

  expect(refused).toBeInstanceOf(AttachmentQuotaError)
  expect(await db.attachments.count()).toBe(2)
})
