// @vitest-environment node
// The Blob of happy-dom does not survive the structured clone of IndexedDB.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { sampleNote } from '@/test/sync_client'
import type { OutboxBackup } from '@/helpers/native_outbox_backup'
import type { LocalAttachment, LocalDatabase } from './database'
import { keepOutbox, restoreOutbox, snapshotOutbox } from './outbox_backup'
import { closeLocalDatabase, deleteLocalDatabase, openLocalDatabase } from './session'
import { closeTestDatabase, freshTestDatabase, TEST_USER_ID } from './test_database'
import { writeEntities } from './writes'

/** The app's files, in memory. */
const files = new Map<string, string>()
const images = new Map<string, Uint8Array>()
const backup: OutboxBackup = {
  load: vi.fn((userId: string) => Promise.resolve(files.get(userId) ?? null)),
  save: vi.fn((userId: string, value: string) => Promise.resolve(void files.set(userId, value))),
  clear: vi.fn(async (userId: string) => {
    files.delete(userId)
    images.clear()
  }),
  loadImage: vi.fn(
    async (_userId: string, id: string) => (images.get(id)?.slice().buffer as ArrayBuffer) ?? null
  ),
  saveImage: vi.fn(async (_userId: string, id: string, bytes: Uint8Array) => void images.set(id, bytes)),
  pruneImages: vi.fn(async (_userId: string, keep: string[]) => {
    for (const id of images.keys()) if (!keep.includes(id)) images.delete(id)
    return [...images.keys()]
  }),
}
let native: OutboxBackup | null = null
vi.mock('@/helpers/native_outbox_backup', () => ({ nativeOutboxBackup: () => native }))

beforeEach(() => {
  files.clear()
  images.clear()
  vi.clearAllMocks()
  native = null
})
afterEach(closeTestDatabase)

async function writeNote(db: LocalDatabase, id = 'n1', title = 'Offline') {
  const { notebook, note } = sampleNote(id, { title })
  await writeEntities(db, [
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
  ])
}

const imageRow = (id: string, state: LocalAttachment['upload_state'] = 'pending'): LocalAttachment => ({
  id,
  user_id: TEST_USER_ID,
  revision: 0,
  sync_seq: 0,
  created_at: '2026-12-10T10:00:00.000Z',
  updated_at: '2026-12-10T10:00:00.000Z',
  deleted_at: null,
  note_id: 'n1',
  filename: `${id}.png`,
  mime_type: 'image/png',
  size_bytes: 5,
  sha256: id,
  upload_state: state,
})

async function addImage(db: LocalDatabase, id: string, state?: LocalAttachment['upload_state']) {
  await db.transaction('rw', db.attachments, db.attachment_blobs, async () => {
    await db.attachment_blobs.put({ id, blob: new Blob([`<${id}>`], { type: 'image/png' }) })
    await db.attachments.put(imageRow(id, state))
  })
}

const imageText = (id: string) => new TextDecoder().decode(images.get(id))

const saved = () => files.get(TEST_USER_ID) ?? ''

test('has nothing to keep when everything was sent', async () => {
  expect(await snapshotOutbox(await freshTestDatabase())).toBeNull()
})

test('keeps what is waiting, and nothing else', async () => {
  const db = await freshTestDatabase()
  await writeNote(db, 'sent', 'Already sent')
  await db.outbox.clear()
  await writeNote(db)

  const snapshot = await snapshotOutbox(db)

  expect(snapshot).toContain('Offline')
  expect(snapshot).not.toContain('Already sent')
})

test('keeps an entity the server refused to create: it exists on this device only', async () => {
  const db = await freshTestDatabase()
  await writeNote(db, 'refused', 'Refused')
  await db.outbox.clear()
  await db.sync_failures.put({
    entity: 'notes',
    id: 'refused',
    reason: 'request',
    created_at: '2026-12-08T10:00:00.000Z',
  })
  const snapshot = await snapshotOutbox(db)

  const erased = await freshTestDatabase()
  await restoreOutbox(erased, snapshot as string)

  expect((await erased.notes.get('refused'))?.title).toBe('Refused')
  expect(await erased.sync_failures.count()).toBe(1)
})

test.each(['not json', 'null', '{"version":99,"entries":[]}', '{"version":1}'])(
  'restores nothing from an unusable file: %s',
  async (raw) => {
    const db = await freshTestDatabase()

    await expect(restoreOutbox(db, raw)).rejects.toThrow()

    expect(await db.outbox.count()).toBe(0)
  }
)

test('saves the queue at each change, then forgets it once empty', async () => {
  native = backup
  const db = await freshTestDatabase()

  await writeNote(db)
  await vi.waitFor(() => expect(saved()).toContain('Offline'))
  await writeNote(db, 'n1', 'Renamed')
  await vi.waitFor(() => expect(saved()).toContain('Renamed'))
  await db.outbox.clear()

  await vi.waitFor(() => expect(files.has(TEST_USER_ID)).toBe(false))
})

test('brings the queue back when the database was erased', async () => {
  native = backup
  await writeNote(await freshTestDatabase())
  await vi.waitFor(() => expect(saved()).toContain('Offline'))
  const file = saved()
  await deleteLocalDatabase(TEST_USER_ID)
  files.set(TEST_USER_ID, file)

  const db = await openLocalDatabase(TEST_USER_ID)

  expect((await db.notes.get('n1'))?.title).toBe('Offline')
  expect((await db.note_summaries.get('n1'))?.title).toBe('Offline')
  expect(await db.outbox.count()).toBe(2)
})

test('a database erased while the app runs costs nothing: the file stays, and comes back at the next opening', async () => {
  native = backup
  const db = await freshTestDatabase()
  await writeNote(db)
  await vi.waitFor(() => expect(saved()).toContain('Offline'))

  // Erased by the system, then opened again, empty, by the next write.
  await Promise.all(db.tables.map((table) => table.clear()))
  await writeNote(db, 'n2', 'Written since')
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(saved()).toContain('Offline')
  closeLocalDatabase()
  const reopened = await openLocalDatabase(TEST_USER_ID)

  expect((await reopened.notes.toArray()).map((note) => note.title).toSorted()).toEqual([
    'Offline',
    'Written since',
  ])
  expect(await reopened.outbox.count()).toBe(4)
  await vi.waitFor(() => expect(saved()).toContain('Written since'))
  expect(saved()).toContain('Offline')
})

test('an edit made since the database was erased wins over the one of the file', async () => {
  const db = await freshTestDatabase()
  await writeNote(db, 'n1', 'From the file')
  const file = (await snapshotOutbox(db)) as string
  const erased = await freshTestDatabase()
  await writeNote(erased, 'n1', 'Written since')

  await restoreOutbox(erased, file)

  expect((await erased.notes.get('n1'))?.title).toBe('Written since')
  expect(await erased.outbox.count()).toBe(2)
})

test('wiping the local data erases the file, even while it is being saved', async () => {
  native = backup
  const db = await freshTestDatabase()
  let finish = () => {}
  vi.mocked(backup.save).mockImplementationOnce(async (userId, value) => {
    await new Promise<void>((resolve) => (finish = resolve))
    files.set(userId, value)
  })
  await writeNote(db)
  await vi.waitFor(() => expect(backup.save).toHaveBeenCalled())

  const wiped = deleteLocalDatabase(TEST_USER_ID)
  finish()
  await wiped

  expect(files.has(TEST_USER_ID)).toBe(false)
})

test('closing the database keeps the file', async () => {
  native = backup
  await writeNote(await freshTestDatabase())
  await vi.waitFor(() => expect(saved()).toContain('Offline'))

  closeLocalDatabase()

  expect(saved()).toContain('Offline')
})

test('opens without a file it cannot read, and leaves it until there is something new', async () => {
  native = backup
  await deleteLocalDatabase(TEST_USER_ID)
  files.set(TEST_USER_ID, 'damaged')
  vi.mocked(backup.clear).mockClear()

  const db = await openLocalDatabase(TEST_USER_ID)
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(saved()).toBe('damaged')
  expect(backup.clear).not.toHaveBeenCalled()

  await writeNote(db)
  await vi.waitFor(() => expect(saved()).toContain('Offline'))
})

test('tries again at the next change after a failed save', async () => {
  const db = await freshTestDatabase()
  vi.mocked(backup.save).mockRejectedValueOnce(new Error('disk full'))
  const keeper = await keepOutbox(db, TEST_USER_ID, backup)
  await writeNote(db)
  await vi.waitFor(() => expect(backup.save).toHaveBeenCalledOnce())

  await writeNote(db, 'n2', 'Second')

  await vi.waitFor(() => expect(saved()).toContain('Second'))
  expect(saved()).toContain('Offline')
  await keeper.stop()
})

test('keeps no file on the web', async () => {
  const db = await freshTestDatabase()

  await writeNote(db)
  await new Promise((resolve) => setTimeout(resolve, 50))

  expect(backup.load).not.toHaveBeenCalled()
  expect(backup.save).not.toHaveBeenCalled()
})

test('keeps each image not sent in its own file, until it is uploaded', async () => {
  native = backup
  const db = await freshTestDatabase()

  await addImage(db, 'sent', 'uploaded')
  await addImage(db, 'i1')
  await addImage(db, 'refused', 'failed')
  await vi.waitFor(() => expect([...images.keys()].toSorted()).toEqual(['i1', 'refused']))
  expect(imageText('i1')).toBe('<i1>')
  await db.attachments.update('i1', { upload_state: 'uploaded' })

  await vi.waitFor(() => expect([...images.keys()]).toEqual(['refused']))
  expect(saved()).not.toContain('i1.png')
})

test('writes an image once, whatever changes after it', async () => {
  native = backup
  const db = await freshTestDatabase()
  await addImage(db, 'i1')
  await vi.waitFor(() => expect(images.has('i1')).toBe(true))

  await writeNote(db)
  await vi.waitFor(() => expect(saved()).toContain('Offline'))
  closeLocalDatabase()
  await openLocalDatabase(TEST_USER_ID)
  await vi.waitFor(() => expect(backup.pruneImages).toHaveBeenCalledTimes(2))

  expect(backup.saveImage).toHaveBeenCalledOnce()
})

test('an image that cannot be saved does not hold the text, and is tried again', async () => {
  native = backup
  const db = await freshTestDatabase()
  vi.mocked(backup.saveImage).mockRejectedValueOnce(new Error('disk full'))
  await addImage(db, 'i1')
  await vi.waitFor(() => expect(backup.saveImage).toHaveBeenCalledOnce())
  expect(images.size).toBe(0)

  await writeNote(db)

  await vi.waitFor(() => expect(images.has('i1')).toBe(true))
  expect(saved()).toContain('Offline')
})

test('brings back the images and the deletions not sent when the database was erased', async () => {
  native = backup
  const db = await freshTestDatabase()
  await addImage(db, 'i1')
  await addImage(db, 'refused', 'failed')
  await db.attachment_deletions.put({ id: 'gone' })
  await vi.waitFor(() => expect(saved()).toContain('gone'))
  await vi.waitFor(() => expect(images.size).toBe(2))
  await Promise.all(db.tables.map((table) => table.clear()))
  closeLocalDatabase()

  const reopened = await openLocalDatabase(TEST_USER_ID)

  expect(await reopened.attachments.get('i1')).toEqual(imageRow('i1'))
  expect((await reopened.attachments.get('refused'))?.upload_state).toBe('failed')
  const blob = (await reopened.attachment_blobs.get('i1'))?.blob as Blob
  expect(await blob.text()).toBe('<i1>')
  expect(blob.type).toBe('image/png')
  expect(await reopened.attachment_deletions.toArray()).toEqual([{ id: 'gone' }])
})

test('an image without a file, or unreadable, does not hold the rest', async () => {
  const db = await freshTestDatabase()
  await writeNote(db)
  for (const id of ['i1', 'i2', 'i3']) await addImage(db, id)
  const file = await snapshotOutbox(db)
  const erased = await freshTestDatabase()

  await restoreOutbox(erased, file, async (id) => {
    if (id === 'i1') throw new Error('unreadable')
    return id === 'i2' ? null : (new TextEncoder().encode('ok').buffer as ArrayBuffer)
  })

  expect(await erased.attachments.toCollection().primaryKeys()).toEqual(['i3'])
  expect((await erased.notes.get('n1'))?.title).toBe('Offline')
})

test('a return cut halfway goes on at the next opening, without the images already back', async () => {
  const db = await freshTestDatabase()
  await writeNote(db)
  await addImage(db, 'i1')
  await addImage(db, 'i2')
  const file = await snapshotOutbox(db)
  const erased = await freshTestDatabase()
  await addImage(erased, 'i1')
  const load = vi.fn(async () => new TextEncoder().encode('ok').buffer as ArrayBuffer)

  await restoreOutbox(erased, file, load)

  expect(load.mock.calls).toEqual([['i2']])
  expect(await erased.attachments.count()).toBe(2)
  expect((await erased.notes.get('n1'))?.title).toBe('Offline')
})

test('reads a file written before the images were kept', async () => {
  const db = await freshTestDatabase()
  await writeNote(db)
  const older = JSON.parse((await snapshotOutbox(db)) as string) as Record<string, unknown>
  delete older.attachments
  delete older.deletions
  const erased = await freshTestDatabase()

  expect(await restoreOutbox(erased, JSON.stringify(older))).toBe(true)

  expect((await erased.notes.get('n1'))?.title).toBe('Offline')
})

test('wiping the local data erases the images', async () => {
  native = backup
  await addImage(await freshTestDatabase(), 'i1')
  await vi.waitFor(() => expect(images.has('i1')).toBe(true))

  await deleteLocalDatabase(TEST_USER_ID)

  expect(images.size).toBe(0)
})
