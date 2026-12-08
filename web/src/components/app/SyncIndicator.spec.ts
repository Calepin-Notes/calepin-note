import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { syncApi } from '@/api/sync'
import { ApiError } from '@/api/errors'
import { TEST_USER_ID } from '@/db/test_database'
import { buildNotebook } from '@/helpers/entities'
import { FakeSyncServer } from '@/test/fake_sync_server'
import {
  cleanUpLibraryTest,
  conflictFixture,
  mountWithStores,
  startLibraryWithInbox,
} from '@/test/components'
import { eventually } from '@/test/library'
import { useLayoutStore } from '@/stores/layout'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useSyncStore } from '@/stores/sync'
import SyncIndicator from './SyncIndicator.vue'

beforeEach(async () => {
  vi.restoreAllMocks()
  const server = new FakeSyncServer()
  vi.spyOn(syncApi, 'push').mockImplementation(async (mutations) => structuredClone(server.push(mutations)))
  vi.spyOn(syncApi, 'pull').mockImplementation(async (since, limit) =>
    structuredClone(server.pull(since, limit))
  )
  await startLibraryWithInbox()
})
afterEach(async () => {
  await useSyncStore().stop()
  await cleanUpLibraryTest()
})

const stateText = (wrapper: ReturnType<typeof mountWithStores>) =>
  wrapper.get('[data-testid="sync-state"]').text()

test('says synced, in a polite live region, with the last sync time', async () => {
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  await sync.waitForInitialSync()

  const wrapper = mountWithStores(SyncIndicator)

  await eventually(() => expect(stateText(wrapper)).toBe('Synced'))
  expect(wrapper.get('[role="status"]').attributes('aria-live')).toBe('polite')
  expect(wrapper.text()).toContain('Last synced:')
})

test('counts pending changes', async () => {
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  await sync.waitForInitialSync()
  const library = useLibraryStore()
  const notebook = buildNotebook(library.newContext(), { name: 'Work', parentId: null, position: 2 })
  await library.transact((tx) => tx.put([{ entity: 'notebooks', record: notebook }]))

  const wrapper = mountWithStores(SyncIndicator)

  await eventually(() => expect(stateText(wrapper)).toBe('1 pending change'))
})

test('says offline when the server cannot be reached', async () => {
  vi.mocked(syncApi.pull).mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  await useSyncStore().start(TEST_USER_ID)
  await useSyncStore().waitForInitialSync()

  const wrapper = mountWithStores(SyncIndicator)

  await eventually(() => expect(stateText(wrapper)).toBe('Offline'))
})

test('says error after a server failure', async () => {
  vi.mocked(syncApi.pull).mockRejectedValue(new ApiError(500, 'E_UNKNOWN'))
  await useSyncStore().start(TEST_USER_ID)
  await useSyncStore().waitForInitialSync()

  const wrapper = mountWithStores(SyncIndicator)

  await eventually(() => expect(stateText(wrapper)).toBe('Sync error'))
})

test('says not synced yet before any sync', () => {
  const wrapper = mountWithStores(SyncIndicator)

  expect(wrapper.text()).toContain('Not synced yet')
})

test('syncs now on demand', async () => {
  const syncNow = vi.spyOn(useSyncStore(), 'syncNow').mockResolvedValue('synced')
  const wrapper = mountWithStores(SyncIndicator)

  await wrapper.get('button[aria-label="Sync now"]').trigger('click')

  expect(syncNow).toHaveBeenCalledOnce()
})

test('spins the sync icon while syncing, only when motion is allowed', async () => {
  vi.mocked(syncApi.pull).mockReturnValue(new Promise(() => undefined))
  await useSyncStore().start(TEST_USER_ID)

  const wrapper = mountWithStores(SyncIndicator)

  await eventually(() =>
    expect(wrapper.get('button[aria-label="Sync now"] svg').classes()).toContain('motion-safe:animate-spin')
  )
  expect(wrapper.get('button[aria-label="Sync now"]').attributes('aria-busy')).toBe('true')
  expect(wrapper.text()).toContain('Syncing…')
})

test('hides the conflicts button without conflicts', () => {
  const wrapper = mountWithStores(SyncIndicator)

  expect(wrapper.find('[data-testid="sync-conflicts"]').exists()).toBe(false)
})

test('shows the conflict count and opens the conflicts list, showing the list column', async () => {
  useSyncStore().conflicts = [conflictFixture('copy')]
  const layout = useLayoutStore()
  layout.toggle('list')
  const wrapper = mountWithStores(SyncIndicator)

  const button = wrapper.get('[data-testid="sync-conflicts"]')
  expect(button.text()).toBe('1 conflict')
  expect(button.attributes('aria-label')).toBe('Show unresolved conflicts (1)')
  await button.trigger('click')

  expect(useNavigationStore().view).toEqual({ kind: 'conflicts' })
  expect(layout.columns.list.collapsed).toBe(false)
})
