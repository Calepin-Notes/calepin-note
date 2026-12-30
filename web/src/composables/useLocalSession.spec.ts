import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { freshTestDatabase, TEST_USER_ID } from '@/db/test_database'
import { syncApi } from '@/api/sync'
import { cleanUpLibraryTest, withSetup } from '@/test/components'
import { eventually } from '@/test/library'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useSyncStore } from '@/stores/sync'
import type { AuthUser } from '@calepin/shared'
import { useLocalSession } from './useLocalSession'

vi.mock('@/api/realtime', () => ({ connectRealtime: () => ({ close: () => undefined }) }))

beforeEach(async () => {
  localStorage.clear()
  setActivePinia(createPinia())
  await freshTestDatabase()
  useAuthStore().user = { id: TEST_USER_ID, email: 'alice@example.test' } as AuthUser
  vi.spyOn(syncApi, 'push').mockResolvedValue({ results: [] })
  vi.spyOn(syncApi, 'pull').mockResolvedValue({ changes: [], next_seq: 0, has_more: false })
})
afterEach(async () => {
  await useSyncStore().stop()
  await cleanUpLibraryTest()
  vi.restoreAllMocks()
})

test('opens the local database, syncs it and gives it its default notebook', async () => {
  const { result } = withSetup(useLocalSession)

  await result.open()

  expect(useLibraryStore().ready).toBe(true)
  expect(result.loadFailed.value).toBe(false)
  await eventually(() => expect(useNotebooksStore().defaultNotebook).not.toBeNull())
})

test('brings the assistant prompts kept on this device into the account before the first sync', async () => {
  const kept = [{ id: '0190c0de-0000-7000-8000-000000000009', name: 'One', instruction: 'First' }]
  localStorage.setItem(`assistant.prompts.${TEST_USER_ID}`, JSON.stringify(kept))
  const { result } = withSetup(useLocalSession)

  await result.open()

  await eventually(() => expect(useLibraryStore().assistantPrompts).toMatchObject(kept))
  await eventually(() =>
    expect(syncApi.push).toHaveBeenCalledWith(
      [expect.objectContaining({ entity: 'assistant_prompts', id: kept[0]?.id })],
      TEST_USER_ID
    )
  )
})

test('an opening overtaken by a close starts nothing more, and is no failure', async () => {
  const startSync = vi.spyOn(useSyncStore(), 'start')
  const { result } = withSetup(useLocalSession)

  const opening = result.open()
  await result.close()
  await opening

  expect(startSync).not.toHaveBeenCalled()
  expect(result.loadFailed.value).toBe(false)
  expect(useLibraryStore().ready).toBe(false)
})

test('does nothing signed out', async () => {
  useAuthStore().user = null
  const { result } = withSetup(useLocalSession)

  await result.open()

  expect(useLibraryStore().ready).toBe(false)
})

test('reports a database that cannot be opened', async () => {
  vi.spyOn(useLibraryStore(), 'start').mockRejectedValueOnce(new Error('blocked'))
  const { result } = withSetup(useLocalSession)

  await result.open()

  expect(result.loadFailed.value).toBe(true)
})

test('retrying opens the database after a failure', async () => {
  vi.spyOn(useLibraryStore(), 'start').mockRejectedValueOnce(new Error('blocked'))
  const { result } = withSetup(useLocalSession)
  await result.open()

  await result.retry()

  expect(result.loadFailed.value).toBe(false)
  expect(result.retrying.value).toBe(false)
  expect(useLibraryStore().ready).toBe(true)
})

test('closing stops the sync and the database, and forgets the open note', async () => {
  const { result } = withSetup(useLocalSession)
  await result.open()
  useNavigationStore().open('n1')

  await result.close()

  expect(useLibraryStore().ready).toBe(false)
  expect(useNavigationStore().openNoteId).toBeNull()
})

test('stops syncing once a newer version takes the database over', async () => {
  const { result } = withSetup(useLocalSession)
  await result.open()
  const stop = vi.spyOn(useSyncStore(), 'stop')

  useLibraryStore().outdated = true

  await eventually(() => expect(stop).toHaveBeenCalled())
})
