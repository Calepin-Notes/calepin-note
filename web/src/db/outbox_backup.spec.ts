import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { sampleNote } from '@/test/sync_client'
import type { OutboxBackup } from '@/helpers/native_outbox_backup'
import type { LocalDatabase } from './database'
import { keepOutbox, restoreOutbox, snapshotOutbox } from './outbox_backup'
import { closeLocalDatabase, deleteLocalDatabase, openLocalDatabase } from './session'
import { closeTestDatabase, freshTestDatabase, TEST_USER_ID } from './test_database'
import { writeEntities } from './writes'

/** The app's files, in memory. */
const files = new Map<string, string>()
const backup: OutboxBackup = {
  load: vi.fn((userId: string) => Promise.resolve(files.get(userId) ?? null)),
  save: vi.fn((userId: string, value: string) => Promise.resolve(void files.set(userId, value))),
  clear: vi.fn((userId: string) => Promise.resolve(void files.delete(userId))),
}
let native: OutboxBackup | null = null
vi.mock('@/helpers/native_outbox_backup', () => ({ nativeOutboxBackup: () => native }))

beforeEach(() => {
  files.clear()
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
