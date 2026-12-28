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
import { useAttachmentsStore } from '@/stores/attachments'
import { useLayoutStore } from '@/stores/layout'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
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

const announcement = (wrapper: ReturnType<typeof mountWithStores>) =>
  wrapper.get('[data-testid="sync-announcement"]')

test('says synced with the last sync time, in a labelled group, without announcing it', async () => {
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  await sync.waitForInitialSync()

  const wrapper = mountWithStores(SyncIndicator)

  await eventually(() => expect(stateText(wrapper)).toBe('Synced'))
  expect(wrapper.text()).toContain('Last synced:')
  expect(wrapper.get('[data-testid="sync-indicator"]').attributes()).toMatchObject({
    role: 'group',
    'aria-label': 'Sync status',
  })
  expect(announcement(wrapper).attributes()).toMatchObject({ role: 'status', 'aria-live': 'polite' })
  expect(announcement(wrapper).text()).toBe('')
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
  expect(announcement(wrapper).text()).toBe('')
  expect(wrapper.find('[data-testid="sync-state"]').attributes('aria-live')).toBeUndefined()
})

test('says offline when the server cannot be reached, and announces it after a delay', async () => {
  vi.mocked(syncApi.pull).mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  await useSyncStore().start(TEST_USER_ID)
  await useSyncStore().waitForInitialSync()

  const wrapper = mountWithStores(SyncIndicator)

  await eventually(() => expect(stateText(wrapper)).toBe('Offline'))
  await vi.waitFor(() => expect(announcement(wrapper).text()).toBe('Offline'), { timeout: 3000 })
})

test('says error after a server failure', async () => {
  vi.mocked(syncApi.pull).mockRejectedValue(new ApiError(500, 'E_UNKNOWN'))
  await useSyncStore().start(TEST_USER_ID)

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
  expect(button.attributes('aria-label')).toBe('1 conflict: show them')
  await button.trigger('click')

  expect(useNavigationStore().view).toEqual({ kind: 'conflicts' })
  expect(layout.columns.list.collapsed).toBe(false)
})

test('counts the conflicts of the whole account and leaves the workspace to list them all', async () => {
  const library = useLibraryStore()
  const other = buildNotebook(library.newContext(), { name: 'Other', parentId: null, position: 2 })
  await library.transact((tx) => tx.put([{ entity: 'notebooks', record: other }]))
  const navigation = useNavigationStore()
  await eventually(() => expect(useNotebooksStore().byId.has(other.id)).toBe(true))
  navigation.enterWorkspace(other.id)
  useSyncStore().conflicts = [conflictFixture('copy-in-inbox')]
  const wrapper = mountWithStores(SyncIndicator)

  expect(wrapper.get('[data-testid="sync-conflicts"]').text()).toBe('1 conflict')
  await wrapper.get('[data-testid="sync-conflicts"]').trigger('click')

  expect(navigation.workspaceId).toBeNull()
  expect(navigation.view).toEqual({ kind: 'conflicts' })
})

test('lists the entities that could not be synced, by kind and name', async () => {
  useSyncStore().failures = [
    { entity: 'notes', id: 'n1', reason: 'invalid', name: 'Plan' },
    { entity: 'tags', id: 't1', reason: 'request', name: '' },
  ]
  const wrapper = mountWithStores(SyncIndicator)

  const button = wrapper.get('[data-testid="sync-failures"] button')
  expect(button.text()).toBe('2 items could not be synced')
  expect(button.attributes('aria-expanded')).toBe('false')
  await button.trigger('click')

  expect(button.attributes('aria-expanded')).toBe('true')
  expect(wrapper.findAll('[data-testid="sync-failure"]').map((item) => item.text())).toEqual([
    'Note: Plan',
    'Tag: Untitled',
  ])
})

test('counts the images still to send in place of the last sync', async () => {
  const wrapper = mountWithStores(SyncIndicator)
  useAttachmentsStore().pendingCount = 2

  await eventually(() => expect(wrapper.text()).toContain('2 images to send'))
  expect(wrapper.text()).not.toContain('Not synced yet')
})

test('retrying the refused images moves the focus to the sync button', async () => {
  const attachments = useAttachmentsStore()
  attachments.failedUploads = [{ id: 'a1', filename: 'cat.webp', noteTitle: 'Plan' }]
  vi.spyOn(attachments, 'retryFailed').mockImplementation(async () => {
    attachments.failedUploads = []
  })
  const wrapper = mountWithStores(SyncIndicator)

  await wrapper.get('[data-testid="failed-uploads"] button').trigger('click')
  await wrapper.findAll('[data-testid="failed-uploads"] button')[1]?.trigger('click')

  await eventually(() => expect(wrapper.find('[data-testid="failed-uploads"]').exists()).toBe(false))
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Sync now')
})

test('a compact indicator cuts its texts and keeps the detail as a tooltip', async () => {
  const wrapper = mountWithStores(SyncIndicator, { compact: true })

  const state = wrapper.get('[data-testid="sync-state"]')
  const detail = state.element.nextElementSibling

  expect(state.classes()).toContain('truncate')
  expect(detail?.classList.contains('truncate')).toBe(true)
  expect(detail?.getAttribute('title')).toBe(detail?.textContent)
})

test.each([
  { day: 'the day of the sync', now: '2026-12-28T18:00:00', shown: 'Last sync: 2:05 PM' },
  { day: 'a later day', now: '2026-12-29T00:01:00', shown: 'Last sync: 12/28/26' },
])('a compact indicator shows a short last sync on $day, whole in the tooltip', async ({ now, shown }) => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) })
  try {
    const last = new Date('2026-12-28T14:05:00').toISOString()
    vi.spyOn(useSyncStore(), 'lastSyncedAt', 'get').mockReturnValue(last)
    const wrapper = mountWithStores(SyncIndicator, { compact: true })

    const detail = wrapper.get('[data-testid="sync-state"]').element.nextElementSibling

    expect(detail?.textContent).toBe(shown)
    expect(detail?.getAttribute('title')).toBe('Last synced: Dec 28, 2026, 2:05 PM')
  } finally {
    vi.useRealTimers()
  }
})

test('a full indicator shows its texts whole, without a tooltip', async () => {
  const wrapper = mountWithStores(SyncIndicator)

  const state = wrapper.get('[data-testid="sync-state"]')

  expect(state.classes()).not.toContain('truncate')
  expect(state.element.nextElementSibling?.hasAttribute('title')).toBe(false)
})

test('announces the images the server refused', async () => {
  useAttachmentsStore().failedUploads = [{ id: 'a1', filename: 'cat.webp', noteTitle: 'Plan' }]
  const wrapper = mountWithStores(SyncIndicator)

  await vi.waitFor(
    () =>
      expect(wrapper.get('[data-testid="sync-announcement"]').text()).toMatch(/1 image could not be sent$/),
    { timeout: 3000 }
  )
})
