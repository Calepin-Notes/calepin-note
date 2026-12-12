import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { SharedNote } from '@calepin/shared'
import { TEST_USER_ID } from '@/db/test_database'
import { ApiError } from '@/api/errors'
import { sharesApi } from '@/api/shares'
import { useLocalDatabase } from '@/db/session'
import { ShareUnavailableError } from '@/helpers/shared_notes'
import { eventually, startTestLibrary } from '@/test/library'
import { useLibraryStore } from './library'
import { useSharesStore } from './shares'
import { useSyncStore } from './sync'

function share(changes: Partial<SharedNote> = {}): SharedNote {
  return {
    id: 's1',
    user_id: TEST_USER_ID,
    revision: 1,
    sync_seq: 3,
    created_at: '2026-12-10T10:00:00.000Z',
    updated_at: '2026-12-10T10:00:00.000Z',
    deleted_at: null,
    note_id: 'n1',
    public_slug: 'AAAAAAAAAAAAAAAAAAAAAA',
    revoked_at: null,
    ...changes,
  }
}

beforeEach(async () => {
  vi.restoreAllMocks()
  await startTestLibrary()
})
afterEach(() => useLibraryStore().stop())

test('no note is shared in an empty library', () => {
  const shares = useSharesStore()

  expect(shares.isShared('n1')).toBe(false)
  expect(shares.activeOf('n1')).toBeNull()
})

test('shows the links stored on the device, active ones only', async () => {
  const shares = useSharesStore()

  await useLocalDatabase().shared_notes.bulkPut([
    share(),
    share({ id: 's2', note_id: 'n2', revoked_at: '2026-12-10T11:00:00.000Z' }),
    share({ id: 's3', note_id: 'n3', deleted_at: '2026-12-10T11:00:00.000Z' }),
  ])

  await eventually(() => expect(shares.isShared('n1')).toBe(true))
  expect(shares.activeOf('n1')).toEqual(share())
  expect(shares.isShared('n2')).toBe(false)
  expect(shares.isShared('n3')).toBe(false)
})

test('saves and syncs the note, then creates the link and stores it at once', async () => {
  const calls: string[] = []
  vi.spyOn(useLibraryStore(), 'flushPending').mockImplementation(async () => void calls.push('flush'))
  vi.spyOn(useSyncStore(), 'syncAfterWrites').mockImplementation(async () => (calls.push('sync'), 'synced'))
  const create = vi.spyOn(sharesApi, 'create').mockImplementation(async () => (calls.push('create'), share()))
  const shares = useSharesStore()

  const created = await shares.create('n1')

  expect(calls).toEqual(['flush', 'sync', 'create'])
  expect(create).toHaveBeenCalledWith('n1', TEST_USER_ID)
  expect(created).toEqual(share())
  expect(await useLocalDatabase().shared_notes.get('s1')).toEqual(share())
  expect(await useLocalDatabase().outbox.count()).toBe(0)
  await eventually(() => expect(shares.isShared('n1')).toBe(true))
})

test('a failed creation stores nothing and queues nothing', async () => {
  vi.spyOn(sharesApi, 'create').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const shares = useSharesStore()

  await expect(shares.create('n1')).rejects.toBeInstanceOf(ApiError)

  expect(await useLocalDatabase().shared_notes.count()).toBe(0)
  expect(await useLocalDatabase().outbox.count()).toBe(0)
})

test('does not ask the server for a link while the sync is offline', async () => {
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID, {
    transport: {
      push: () => Promise.reject(new ApiError(0, 'E_NETWORK')),
      pull: () => Promise.reject(new ApiError(0, 'E_NETWORK')),
    },
    locks: null,
  })
  const create = vi.spyOn(sharesApi, 'create').mockResolvedValue(share())
  const shares = useSharesStore()

  const error = await shares.create('n1').catch((caught: unknown) => caught)
  await sync.stop()

  expect(error).toBeInstanceOf(ShareUnavailableError)
  expect((error as ShareUnavailableError).problem).toBe('offline')
  expect(create).not.toHaveBeenCalled()
})

test('revokes the link on the server, then marks the stored row', async () => {
  await useLocalDatabase().shared_notes.put(share())
  const revoke = vi.spyOn(sharesApi, 'revoke').mockResolvedValue()
  const shares = useSharesStore()
  await eventually(() => expect(shares.isShared('n1')).toBe(true))

  await shares.revoke('n1')

  expect(revoke).toHaveBeenCalledWith('n1', TEST_USER_ID)
  expect((await useLocalDatabase().shared_notes.get('s1'))?.revoked_at).not.toBeNull()
  expect(await useLocalDatabase().outbox.count()).toBe(0)
  await eventually(() => expect(shares.isShared('n1')).toBe(false))
})

test('a failed revocation leaves the link as it was', async () => {
  await useLocalDatabase().shared_notes.put(share())
  vi.spyOn(sharesApi, 'revoke').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const shares = useSharesStore()

  await expect(shares.revoke('n1')).rejects.toBeInstanceOf(ApiError)

  expect(await useLocalDatabase().shared_notes.get('s1')).toEqual(share())
})

test('opens and closes the share dialog of a note', () => {
  const shares = useSharesStore()

  shares.openDialog('n1')
  const opened = shares.dialogNoteId
  shares.closeDialog()

  expect(opened).toBe('n1')
  expect(shares.dialogNoteId).toBeNull()
})

test('the links are forgotten when the library stops', async () => {
  await useLocalDatabase().shared_notes.put(share())
  const shares = useSharesStore()
  await eventually(() => expect(shares.isShared('n1')).toBe(true))

  await useLibraryStore().stop()

  expect(shares.isShared('n1')).toBe(false)
})
