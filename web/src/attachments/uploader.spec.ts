import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError } from '@/api/errors'
import type { LocalAttachment, LocalDatabase } from '@/db/database'
import { freshTestDatabase, closeTestDatabase, TEST_USER_ID } from '@/db/test_database'
import { backoffDelay } from '@/helpers/sync_timing'
import { fakeAttachmentServer, type FakeAttachmentServer } from '@/test/attachments'
import { AttachmentUploader } from './uploader'

/** The real timer, kept before the tests fake `setTimeout`. */
const realSetTimeout = globalThis.setTimeout

let db: LocalDatabase
let server: FakeAttachmentServer
let uploader: AttachmentUploader

function row(id: string, state: LocalAttachment['upload_state'] = 'pending'): LocalAttachment {
  return {
    id,
    user_id: TEST_USER_ID,
    revision: 0,
    sync_seq: 0,
    created_at: '2026-12-10T10:00:00.000Z',
    updated_at: '2026-12-10T10:00:00.000Z',
    deleted_at: null,
    note_id: 'n1',
    filename: `${id}.webp`,
    mime_type: 'image/webp',
    size_bytes: 4,
    sha256: `hash-${id}`,
    upload_state: state,
  }
}

async function store(id: string, state: LocalAttachment['upload_state'] = 'pending'): Promise<void> {
  await db.attachments.put(row(id, state))
  await db.attachment_blobs.put({ id, blob: new Blob([id], { type: 'image/webp' }) })
}

function newUploader(): AttachmentUploader {
  return new AttachmentUploader({ db, userId: TEST_USER_ID, transport: server, locks: null })
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  db = await freshTestDatabase()
  server = fakeAttachmentServer()
  uploader = newUploader()
  uploader.start()
  // The first pass, over an empty queue.
  await settle(0)
})
afterEach(async () => {
  await uploader.stop()
  vi.useRealTimers()
  closeTestDatabase()
})

/**
 * Polls with the real timer until the assertion holds. `vi.waitFor`
 * would advance the fake timers while it polls and break the delays tested.
 */
async function until(assertion: () => void | Promise<void>): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await assertion()
    } catch (error) {
      if (attempt > 500) throw error
      await new Promise((resolve) => realSetTimeout(resolve, 0))
    }
  }
}

/** Runs due timers and the work they start. */
async function settle(ms = 0): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms)
}

test('uploads the pending files whole, with their metadata, and marks them uploaded', async () => {
  await store('a')
  await store('b')

  await uploader.run()

  expect(server.uploads.map((upload) => upload.id)).toEqual(['a', 'b'])
  expect(server.uploads[0]).toEqual({
    id: 'a',
    noteId: 'n1',
    filename: 'a.webp',
    sha256: 'hash-a',
    type: 'image/webp',
  })
  expect((await db.attachments.get('a'))?.upload_state).toBe('uploaded')
  expect(await db.attachments.get('a')).toMatchObject({ revision: 1, sync_seq: 3 })
})

test('leaves uploaded and failed files alone', async () => {
  await store('done', 'uploaded')
  await store('bad', 'failed')

  await uploader.run()

  expect(server.upload).not.toHaveBeenCalled()
})

test('sends only the refused files asked for again, at once', async () => {
  await store('bad', 'failed')
  await store('other', 'failed')
  await store('done', 'uploaded')

  await uploader.retry(['bad', 'done'])
  await settle(0)

  await until(async () => expect((await db.attachments.get('bad'))?.upload_state).toBe('uploaded'))
  expect(server.uploads.map((upload) => upload.id)).toEqual(['bad'])
  expect((await db.attachments.get('other'))?.upload_state).toBe('failed')
})

test('a retry does not wait for the backoff of the queue', async () => {
  await store('a')
  server.uploadErrors.push(new ApiError(0, 'E_NETWORK'))
  await uploader.run()
  await store('bad', 'failed')

  await uploader.retry(['bad'])
  await settle(0)

  await until(() => expect(server.uploads.map((upload) => upload.id).sort()).toEqual(['a', 'bad']))
})

test('sends the whole file again after a cut connection, with a backoff', async () => {
  await store('a')
  server.uploadErrors.push(new ApiError(0, 'E_NETWORK'))

  await uploader.run()
  expect((await db.attachments.get('a'))?.upload_state).toBe('pending')
  expect(server.upload).toHaveBeenCalledTimes(1)

  await settle(backoffDelay(1) - 1)
  expect(server.upload).toHaveBeenCalledTimes(1)
  await settle(1)
  await until(() => expect(server.upload).toHaveBeenCalledTimes(2))
  await until(async () => expect((await db.attachments.get('a'))?.upload_state).toBe('uploaded'))
  expect(server.uploads).toHaveLength(1)
})

test('lengthens the delay while the server keeps failing', async () => {
  await store('a')
  server.uploadErrors.push(new ApiError(503, 'E_UNKNOWN'), new ApiError(503, 'E_UNKNOWN'))

  await uploader.run()
  await settle(backoffDelay(1))
  await until(() => expect(server.upload).toHaveBeenCalledTimes(2))
  await settle(backoffDelay(2) - 1)
  expect(server.upload).toHaveBeenCalledTimes(2)
  await settle(1)
  await until(() => expect(server.upload).toHaveBeenCalledTimes(3))
})

async function storeNote(id = 'n1'): Promise<void> {
  await db.notes.put({ id, title: '', body: '', tags: [] } as never)
}

test('waits for the note to reach the server (404) while the note exists locally', async () => {
  await storeNote()
  await store('a')
  server.uploadErrors.push(new ApiError(404, 'E_NOTE_NOT_FOUND'))

  await uploader.run()

  expect((await db.attachments.get('a'))?.upload_state).toBe('pending')
})

test('a file whose note is not on the server yet does not block the next files', async () => {
  await storeNote()
  await store('a')
  await store('b')
  server.uploadErrors.push(new ApiError(404, 'E_NOTE_NOT_FOUND'))

  await uploader.run()

  expect((await db.attachments.get('b'))?.upload_state).toBe('uploaded')
  expect((await db.attachments.get('a'))?.upload_state).toBe('pending')
  await settle(backoffDelay(1))
  await until(async () => expect((await db.attachments.get('a'))?.upload_state).toBe('uploaded'))
})

test('sends no file while its note is still in the sync queue, however long, then sends it', async () => {
  await db.notes.put({ id: 'n1', title: '', body: '', tags: [], revision: 0, deleted_at: null } as never)
  await db.outbox.add({ entity: 'notes', id: 'n1', mutation_id: 'm1' } as never)
  await store('a')
  await db.attachments.put({ ...row('b'), note_id: 'n2' })
  await db.attachment_blobs.put({ id: 'b', blob: new Blob(['b'], { type: 'image/webp' }) })

  await uploader.run()
  for (let minute = 0; minute < 20; minute += 1) await settle(60_000)
  expect(server.uploads.map((upload) => upload.id)).toEqual(['b'])
  expect((await db.attachments.get('a'))?.upload_state).toBe('pending')

  await db.outbox.clear()
  await db.notes.update('n1', { revision: 1 })
  await until(async () => {
    await settle(30_000)
    expect((await db.attachments.get('a'))?.upload_state).toBe('uploaded')
  })
  expect(server.upload).toHaveBeenCalledTimes(2)
})

test('drops a file whose note no longer exists locally (404)', async () => {
  await store('a')
  await store('b')
  server.uploadErrors.push(new ApiError(404, 'E_NOTE_NOT_FOUND'))

  await uploader.run()

  expect(await db.attachments.get('a')).toBeUndefined()
  expect(await db.attachment_blobs.get('a')).toBeUndefined()
  expect((await db.attachments.get('b'))?.upload_state).toBe('uploaded')
})

test('marks a file failed when its note was rejected by the sync (404)', async () => {
  await storeNote()
  await db.sync_failures.put({ entity: 'notes', id: 'n1', reason: 'request', created_at: 'x' })
  await store('a')
  server.uploadErrors.push(new ApiError(404, 'E_NOTE_NOT_FOUND'))

  await uploader.run()

  expect((await db.attachments.get('a'))?.upload_state).toBe('failed')
})

test('gives up on a note that never reaches the server after several attempts (404)', async () => {
  await storeNote()
  await store('a')
  for (let attempt = 0; attempt < 20; attempt += 1) {
    server.uploadErrors.push(new ApiError(404, 'E_NOTE_NOT_FOUND'))
  }

  await uploader.run()
  for (let round = 1; round <= 10; round += 1) await settle(backoffDelay(round))

  await until(async () => expect((await db.attachments.get('a'))?.upload_state).toBe('failed'))
})

test('a server error on one file does not block the next files', async () => {
  await store('a')
  await store('b')
  server.uploadErrors.push(new ApiError(503, 'E_UNKNOWN'))

  await uploader.run()

  expect((await db.attachments.get('b'))?.upload_state).toBe('uploaded')
})

/** The server refuses for now: too many requests (issue #426). */
const tooMany = (retryAfterMs: number | null) =>
  new ApiError(429, 'E_TOO_MANY_REQUESTS', {}, {}, retryAfterMs)

/** Checks that the queue sends nothing before `ms`, then sends everything. */
async function expectResumesAfter(ms: number, sentBefore: number): Promise<void> {
  await settle(ms - 1)
  expect(server.upload).toHaveBeenCalledTimes(sentBefore)
  await settle(1)
  await until(async () =>
    expect(await db.attachments.where('upload_state').equals('uploaded').count()).toBe(
      await db.attachments.count()
    )
  )
}

test('a 429 stops the pass, keeps every file pending and resumes after the wait it asks for', async () => {
  for (const id of ['a', 'b', 'c']) await store(id)
  server.uploadErrors.push(tooMany(42_000))

  await uploader.run()

  expect(server.upload).toHaveBeenCalledTimes(1)
  expect(await db.attachments.where('upload_state').equals('pending').count()).toBe(3)
  await expectResumesAfter(42_000, 1)
  expect(server.uploads.map((upload) => upload.id)).toEqual(['a', 'b', 'c'])
})

test('a 429 without a wait stops the pass and keeps the usual backoff', async () => {
  await store('a')
  await store('b')
  server.uploadErrors.push(tooMany(null))

  await uploader.run()

  expect(server.upload).toHaveBeenCalledTimes(1)
  await expectResumesAfter(backoffDelay(1), 1)
})

test('back online, a new file or a pass asked for meanwhile does not cut the wait of a 429 short', async () => {
  await store('a')
  server.uploadErrors.push(tooMany(42_000))
  const running = uploader.run()
  void uploader.run()
  await running

  window.dispatchEvent(new Event('online'))
  await store('b')
  uploader.kick()

  await expectResumesAfter(42_000, 1)
})

test.each([
  ['asked for', 42_000, 42_000],
  ['of the usual backoff', null, backoffDelay(1)],
])('the backoff of one file does not cut the wait %s by a 429 short', async (_name, asked, wait) => {
  await store('a')
  await store('b')
  server.uploadErrors.push(new ApiError(503, 'E_UNKNOWN'))
  server.uploadErrors.push(tooMany(asked))

  await uploader.run()

  expect(server.upload).toHaveBeenCalledTimes(2)
  await expectResumesAfter(wait, 2)
})

test('files refused by 429 again and again are never given up', async () => {
  await store('a')
  for (let attempt = 0; attempt < 12; attempt += 1) server.uploadErrors.push(tooMany(2_000))

  for (let attempt = 1; attempt <= 12; attempt += 1) await uploader.run()

  expect(server.upload).toHaveBeenCalledTimes(12)
  expect((await db.attachments.get('a'))?.upload_state).toBe('pending')
})

test('a retry asked for by the user does not wait for the end of a 429', async () => {
  await store('a')
  server.uploadErrors.push(tooMany(42_000))
  await uploader.run()
  await store('bad', 'failed')

  await uploader.retry(['bad'])
  await settle(0)

  await until(() => expect(server.uploads.map((upload) => upload.id).sort()).toEqual(['a', 'bad']))
})

test('a 429 on a deletion keeps it queued and makes the uploads wait too', async () => {
  await db.attachment_deletions.put({ id: 'x' })
  await store('a')
  server.removeErrors.push(tooMany(42_000))

  await uploader.run()

  expect(await db.attachment_deletions.toArray()).toEqual([{ id: 'x' }])
  await expectResumesAfter(42_000, 0)
  expect(await db.attachment_deletions.count()).toBe(0)
})

test('sends the DELETE right after an upload when the file was deleted while it was in flight', async () => {
  await store('a')
  server.upload.mockImplementationOnce(async (id, blob) => {
    // The user deletes the file while the PUT is on its way.
    await db.attachment_blobs.delete(id)
    await db.attachments.delete(id)
    await db.attachment_deletions.put({ id })
    server.files.set(id, blob)
    return null
  })

  await uploader.run()

  expect(server.remove).toHaveBeenCalledWith('a')
  expect(server.files.has('a')).toBe(false)
  expect(await db.attachment_deletions.count()).toBe(0)
})

test('does not touch the database once stopped, even when an upload lands later', async () => {
  await store('a')
  let land: () => void = () => undefined
  server.upload.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        land = () => resolve(null)
      })
  )
  const running = uploader.run()
  await until(() => expect(server.upload).toHaveBeenCalledTimes(1))
  const stopping = uploader.stop()

  land()
  await Promise.all([running, stopping])

  expect((await db.attachments.get('a'))?.upload_state).toBe('pending')
  await settle(10 * 60_000)
  expect(server.upload).toHaveBeenCalledTimes(1)
})

test('a stopped uploader does not wake up from a file backoff', async () => {
  await store('a')
  server.uploadErrors.push(new ApiError(503, 'E_UNKNOWN'))
  await uploader.run()
  await uploader.stop()

  await settle(10 * 60_000)

  expect(server.upload).toHaveBeenCalledTimes(1)
})

test('runs again as soon as the browser is back online', async () => {
  await store('a')
  server.uploadErrors.push(new ApiError(0, 'E_NETWORK'))
  await uploader.run()

  window.dispatchEvent(new Event('online'))
  await settle(0)

  await until(async () => expect((await db.attachments.get('a'))?.upload_state).toBe('uploaded'))
})

test.each([
  [413, 'E_ATTACHMENT_TOO_LARGE'],
  [413, 'E_ATTACHMENT_QUOTA_EXCEEDED'],
  [415, 'E_ATTACHMENT_UNSUPPORTED_TYPE'],
  [409, 'E_ATTACHMENT_CONFLICT'],
])(
  'marks the file failed on a definitive refusal (%i %s) and goes on with the next',
  async (status, code) => {
    await store('a')
    await store('b')
    server.uploadErrors.push(new ApiError(status, code))

    await uploader.run()

    expect((await db.attachments.get('a'))?.upload_state).toBe('failed')
    expect((await db.attachments.get('b'))?.upload_state).toBe('uploaded')
  }
)

test('retries damaged bytes (422) a few times, then gives up', async () => {
  await store('a')
  for (let attempt = 0; attempt < 4; attempt += 1) {
    server.uploadErrors.push(new ApiError(422, 'E_ATTACHMENT_CHECKSUM_MISMATCH'))
  }

  await uploader.run()
  expect((await db.attachments.get('a'))?.upload_state).toBe('pending')
  for (let round = 1; round <= 3; round += 1) await settle(backoffDelay(round))

  await until(async () => expect((await db.attachments.get('a'))?.upload_state).toBe('failed'))
  expect(server.upload).toHaveBeenCalledTimes(4)
})

test('stops for good when the session expired, files kept', async () => {
  await store('a')
  server.uploadErrors.push(new ApiError(401, 'E_UNAUTHORIZED'))

  await uploader.run()
  await settle(10 * 60_000)

  expect(server.upload).toHaveBeenCalledTimes(1)
  expect((await db.attachments.get('a'))?.upload_state).toBe('pending')
  expect(await db.attachment_blobs.get('a')).toBeDefined()
})

test('survives a reload: a new queue sends what an earlier one left pending', async () => {
  await store('a')
  server.uploadErrors.push(new ApiError(0, 'E_NETWORK'))
  await uploader.run()
  await uploader.stop()

  uploader = newUploader()
  uploader.start()
  await settle(0)

  await until(() => expect(server.uploads.map((upload) => upload.id)).toEqual(['a']))
})

test('sends the queued deletions and forgets them', async () => {
  await db.attachment_deletions.bulkPut([{ id: 'x' }, { id: 'y' }])

  await uploader.run()

  expect(server.remove.mock.calls.map((call) => call[0])).toEqual(['x', 'y'])
  expect(await db.attachment_deletions.count()).toBe(0)
})

test('keeps a deletion queued while offline', async () => {
  await db.attachment_deletions.put({ id: 'x' })
  server.removeErrors.push(new ApiError(0, 'E_NETWORK'))

  await uploader.run()

  expect(await db.attachment_deletions.toArray()).toEqual([{ id: 'x' }])
})

test('treats an already deleted file (404) as deleted', async () => {
  await db.attachment_deletions.put({ id: 'x' })
  server.removeErrors.push(new ApiError(404, 'E_ATTACHMENT_NOT_FOUND'))

  await uploader.run()

  expect(await db.attachment_deletions.count()).toBe(0)
})

test.each([400, 403, 409])(
  'drops a deletion the server refuses for good (%i) and goes on with the others',
  async (status) => {
    await db.attachment_deletions.bulkPut([{ id: 'x' }, { id: 'y' }])
    server.removeErrors.push(new ApiError(status, 'E_REFUSED'))

    await uploader.run()

    expect(server.remove.mock.calls.map((call) => call[0])).toEqual(['x', 'y'])
    expect(await db.attachment_deletions.count()).toBe(0)
  }
)

test('a refused deletion does not block the uploads', async () => {
  await db.attachment_deletions.put({ id: 'x' })
  await store('a')
  server.removeErrors.push(new ApiError(403, 'E_FORBIDDEN'))

  await uploader.run()

  expect((await db.attachments.get('a'))?.upload_state).toBe('uploaded')
})

test('keeps a deletion queued when the session expired', async () => {
  await db.attachment_deletions.put({ id: 'x' })
  server.removeErrors.push(new ApiError(401, 'E_UNAUTHORIZED'))

  await uploader.run()

  expect(await db.attachment_deletions.toArray()).toEqual([{ id: 'x' }])
})

test('does nothing once stopped', async () => {
  await store('a')
  await uploader.stop()

  await uploader.run()

  expect(server.upload).not.toHaveBeenCalled()
})

test('does not run twice at once: a request meanwhile runs right after', async () => {
  await store('a')

  void uploader.run()
  void uploader.run()
  await settle(0)
  await uploader.run()

  expect(server.upload).toHaveBeenCalledTimes(1)
})

test('lets another tab that holds the lock do the work', async () => {
  await store('a')
  const busy = {
    request: async (_name: string, _options: unknown, callback: (lock: unknown) => Promise<unknown>) =>
      callback(null),
  }
  await uploader.stop()
  uploader = new AttachmentUploader({ db, userId: TEST_USER_ID, transport: server, locks: busy as never })
  uploader.start()

  await uploader.run()

  expect(server.upload).not.toHaveBeenCalled()
})
