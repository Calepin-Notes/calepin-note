import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { syncApi } from '@/api/sync'
import { ApiError } from '@/api/errors'
import { TEST_USER_ID } from '@/db/test_database'
import { useLocalDatabase } from '@/db/session'
import { buildNote, buildNotebook } from '@/helpers/entities'
import { i18n } from '@/i18n'
import { FakeSyncServer } from '@/test/fake_sync_server'
import { eventually, startTestLibrary } from '@/test/library'
import { useAttachmentsStore } from './attachments'
import { useLibraryStore } from './library'
import { useSyncStore } from './sync'

const now = '2026-12-08T00:00:00.000Z'
let server: FakeSyncServer

beforeEach(async () => {
  vi.restoreAllMocks()
  i18n.global.locale.value = 'en'
  server = new FakeSyncServer()
  vi.spyOn(syncApi, 'push').mockImplementation(async (mutations) => structuredClone(server.push(mutations)))
  vi.spyOn(syncApi, 'pull').mockImplementation(async (since, limit) =>
    structuredClone(server.pull(since, limit))
  )
  await startTestLibrary()
})
afterEach(async () => {
  await useSyncStore().stop()
  await useLibraryStore().stop()
})

async function writeNotebook(): Promise<void> {
  const library = useLibraryStore()
  const notebook = buildNotebook(library.newContext(), { name: 'Inbox', parentId: null, position: 1 })
  await library.transact((tx) => tx.put([{ entity: 'notebooks', record: notebook }]))
}

test('is synced with nothing pending after the first cycle', async () => {
  const sync = useSyncStore()

  await sync.start(TEST_USER_ID)
  await sync.waitForInitialSync()

  expect(sync.state).toBe('synced')
  expect(sync.lastSyncedAt).not.toBeNull()
  expect(syncApi.pull).toHaveBeenCalledWith(0, 500, TEST_USER_ID)
})

test('evicts the object URLs of the attachments removed by a pull', async () => {
  const evict = vi.spyOn(useAttachmentsStore(), 'evict')
  vi.mocked(syncApi.pull).mockResolvedValue({
    changes: [
      {
        entity: 'attachments',
        data: {
          id: 'f1',
          user_id: TEST_USER_ID,
          revision: 2,
          sync_seq: 5,
          created_at: now,
          updated_at: now,
          deleted_at: now,
          note_id: 'n1',
          filename: 'a.webp',
          mime_type: 'image/webp',
          size_bytes: 3,
          sha256: 'abc',
        },
      },
    ],
    next_seq: 5,
    has_more: false,
  })
  const sync = useSyncStore()

  await sync.start(TEST_USER_ID)
  await sync.waitForInitialSync()

  expect(evict).toHaveBeenCalledWith(['f1'])
})

test('counts pending entities live, then pushes them on syncNow', async () => {
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  await sync.waitForInitialSync()

  await writeNotebook()
  await eventually(() => expect(sync.pendingCount).toBe(1))
  expect(sync.state).toBe('pending')
  await sync.syncNow()

  await eventually(() => expect(sync.pendingCount).toBe(0))
  expect(sync.state).toBe('synced')
  expect(server.all('notebooks')).toHaveLength(1)
})

test('is offline when the server cannot be reached, and settles the initial sync', async () => {
  vi.mocked(syncApi.pull).mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const sync = useSyncStore()

  await sync.start(TEST_USER_ID)
  await sync.waitForInitialSync()

  expect(sync.state).toBe('offline')
  expect(sync.errorReason).toBeNull()
})

test('reports an expired session as an error and keeps the outbox', async () => {
  vi.mocked(syncApi.push).mockRejectedValue(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))
  await writeNotebook()
  const sync = useSyncStore()

  await sync.start(TEST_USER_ID)
  await eventually(() => expect(sync.state).toBe('error'))

  expect(sync.errorReason).toBe('auth')
  expect(await useLocalDatabase().outbox.count()).toBe(1)
})

/** Whether `promise` settled after the pending work ran. */
async function settled(promise: Promise<unknown>): Promise<boolean> {
  let done = false
  void promise.then(() => (done = true))
  await new Promise((resolve) => setTimeout(resolve, 50))
  return done
}

test('waits for the first pull of another tab when the lock is busy, then lets the default notebook be created', async () => {
  let requests = 0
  const busyLocks = {
    request: async <T>(_n: string, _o: unknown, callback: (lock: unknown) => Promise<T>) => {
      requests += 1
      return callback(null)
    },
  }
  const sync = useSyncStore()

  await sync.start(TEST_USER_ID, { locks: busyLocks })
  await eventually(() => expect(requests).toBe(1))
  await eventually(() => expect(sync.syncing).toBe(false))

  expect(await settled(sync.waitForInitialSync())).toBe(false)
  await useLocalDatabase().sync_state.put({ key: 'initial_pull_done', value: true })
  await expect(sync.waitForInitialSync()).resolves.toBeUndefined()
})

test('keeps waiting after a server failure of the first cycle', async () => {
  vi.mocked(syncApi.pull).mockRejectedValue(new ApiError(503, 'E_UNKNOWN'))
  const sync = useSyncStore()

  await sync.start(TEST_USER_ID)
  await eventually(() => expect(sync.errorReason).toBe('server'))

  expect(await settled(sync.waitForInitialSync())).toBe(false)
})

test('waits for the first pull when the browser reports offline but the server answers', async () => {
  // Issue #185: navigator.onLine can be false while the server answers. Creating
  // the default notebook before the pull gave the account a second Inbox.
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  let answerPull: () => void = () => undefined
  vi.mocked(syncApi.pull).mockImplementation(
    (since, limit) =>
      new Promise((resolve) => (answerPull = () => resolve(structuredClone(server.pull(since, limit)))))
  )
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  await eventually(() => expect(syncApi.pull).toHaveBeenCalled())

  expect(await settled(sync.waitForInitialSync())).toBe(false)
  answerPull()
  await expect(sync.waitForInitialSync()).resolves.toBeUndefined()
})

test('says the initial sync is pending until the first pull is done', async () => {
  let answer = () => {}
  const answered = new Promise<void>((resolve) => (answer = resolve))
  vi.mocked(syncApi.pull).mockImplementation(async (since, limit) => {
    await answered
    return structuredClone(server.pull(since, limit))
  })
  const sync = useSyncStore()
  expect(sync.initialSyncPending).toBe(false)

  await sync.start(TEST_USER_ID)
  expect(sync.initialSyncPending).toBe(true)
  answer()

  await eventually(() => expect(sync.initialSyncPending).toBe(false))
})

test('no longer says the initial sync is pending once offline', async () => {
  vi.mocked(syncApi.pull).mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const sync = useSyncStore()

  await sync.start(TEST_USER_ID)

  await eventually(() => expect(sync.initialSyncPending).toBe(false))
  expect(sync.state).toBe('offline')
})

test('no longer says the initial sync is pending once stopped', async () => {
  vi.mocked(syncApi.pull).mockRejectedValue(new ApiError(503, 'E_UNKNOWN'))
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  await eventually(() => expect(sync.errorReason).toBe('server'))
  expect(sync.initialSyncPending).toBe(true)

  await sync.stop()

  expect(sync.initialSyncPending).toBe(false)
})

test('keeps waiting when the browser says it went offline, until a cycle cannot reach the server', async () => {
  vi.mocked(syncApi.pull).mockReturnValue(new Promise(() => undefined))
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  await eventually(() => expect(syncApi.pull).toHaveBeenCalled())

  window.dispatchEvent(new Event('offline'))

  expect(await settled(sync.waitForInitialSync())).toBe(false)
})

test('stops waiting once a cycle fails to reach the server', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  vi.mocked(syncApi.pull).mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const sync = useSyncStore()

  await sync.start(TEST_USER_ID)

  await expect(sync.waitForInitialSync()).resolves.toBeUndefined()
  expect(sync.state).toBe('offline')
})

test('lists entities the server refused, with their name, until they are deleted', async () => {
  const db = useLocalDatabase()
  const note = buildNote({ userId: TEST_USER_ID, id: 'n1', now }, { notebookId: 'nb', title: 'Plan' })
  await db.notes.put(note)
  await db.sync_failures.put({ entity: 'notes', id: 'n1', reason: 'invalid', created_at: now })
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)

  await eventually(() =>
    expect(sync.failures).toEqual([{ entity: 'notes', id: 'n1', reason: 'invalid', name: 'Plan' }])
  )
  expect(sync.isRefused('notes', 'n1')).toBe(true)
  expect(sync.isRefused('tags', 'n1')).toBe(false)
  await db.notes.put({ ...note, deleted_at: now })

  await eventually(() => expect(sync.failures).toEqual([]))
  expect(sync.isRefused('notes', 'n1')).toBe(false)
})

test('a cycle after writes waits for the running one, then runs a new one', async () => {
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  await sync.waitForInitialSync()
  const pulls = vi.mocked(syncApi.pull).mock.calls.length

  expect(await sync.syncAfterWrites()).toBe('synced')

  expect(vi.mocked(syncApi.pull).mock.calls.length).toBeGreaterThan(pulls)
})

test('adopts a server note unless it has pending local writes', async () => {
  const db = useLocalDatabase()
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  const note = {
    ...buildNote({ userId: TEST_USER_ID, id: 'n1', now }, { notebookId: 'nb', title: 'Server' }),
    revision: 4,
  }

  expect(await sync.adoptServerNote(note)).toBe(true)
  expect(await db.notes.get('n1')).toMatchObject({ title: 'Server', revision: 4 })
  expect((await db.bases.get(['notes', 'n1']))?.record).toMatchObject({ revision: 4 })
  expect(await sync.pendingCountOfNote('n1')).toBe(0)

  await db.outbox.add({ entity: 'notes', id: 'n1', mutation_id: 'm' })
  expect(await sync.adoptServerNote({ ...note, title: 'Newer', revision: 5 })).toBe(false)
  expect(await db.notes.get('n1')).toMatchObject({ title: 'Server' })
  expect(await sync.pendingCountOfNote('n1')).toBe(1)
})

test('does not wait for the network once a first pull completed', async () => {
  await useLocalDatabase().sync_state.put({ key: 'initial_pull_done', value: true })
  vi.mocked(syncApi.pull).mockReturnValue(new Promise(() => undefined))
  const sync = useSyncStore()

  await sync.start(TEST_USER_ID)

  await expect(sync.waitForInitialSync()).resolves.toBeUndefined()
})

test('lists unresolved conflicts by copy and resolves them', async () => {
  const db = useLocalDatabase()
  const copy = buildNote({ userId: TEST_USER_ID, id: 'copy', now }, { notebookId: 'nb' })
  await db.notes.put(copy)
  await db.conflicts.put({
    id: 'c1',
    entity: 'notes',
    entity_id: 'original',
    copy_id: 'copy',
    created_at: now,
  })
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)

  await eventually(() => expect(sync.conflictCount).toBe(1))
  expect(sync.conflictByCopyId.get('copy')?.entity_id).toBe('original')
  await sync.markConflictResolved('c1')

  await eventually(() => expect(sync.conflictCount).toBe(0))
})

test('trashing the conflict copy resolves the conflict', async () => {
  const db = useLocalDatabase()
  const copy = buildNote({ userId: TEST_USER_ID, id: 'copy', now }, { notebookId: 'nb' })
  await db.notes.put(copy)
  await db.conflicts.put({
    id: 'c1',
    entity: 'notes',
    entity_id: 'original',
    copy_id: 'copy',
    created_at: now,
  })
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  await eventually(() => expect(sync.conflictCount).toBe(1))

  await db.notes.put({ ...copy, trashed_at: now })

  await eventually(() => expect(sync.conflictCount).toBe(0))
})

test('titles conflict copies in the interface language', async () => {
  i18n.global.locale.value = 'fr'
  const db = useLocalDatabase()
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  await sync.waitForInitialSync()
  const notebook = buildNotebook(
    { userId: TEST_USER_ID, id: 'nb', now },
    { name: 'Inbox', parentId: null, position: 1 }
  )
  server.write('notebooks', { ...notebook })
  server.write('notes', {
    ...buildNote({ userId: TEST_USER_ID, id: 'n1', now }, { notebookId: 'nb', title: 'Plan' }),
  })
  await sync.syncNow()
  server.write('notes', { id: 'n1', body: 'server' })
  await useLibraryStore().transact(async (tx) => {
    const local = await tx.get('notes', 'n1')
    if (local) await tx.put([{ entity: 'notes', record: { ...local, body: 'local' } }])
  })

  await sync.syncNow()

  const copy = (await db.notes.toArray()).find((note) => note.id !== 'n1')
  expect(copy?.title).toMatch(/^Plan \(conflit du \d{2}\/\d{2}\/\d{4}\)$/)
})

test('stop resets the status and stops syncing', async () => {
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  await sync.waitForInitialSync()

  await sync.stop()

  expect(sync.lastSyncedAt).toBeNull()
  expect(await sync.syncNow()).toBeNull()
})
