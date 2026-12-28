import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError } from '@/api/errors'
import { syncApi } from '@/api/sync'
import { TEST_USER_ID } from '@/db/test_database'
import {
  cleanUpLibraryTest,
  conflictFixture,
  mountWithStores,
  startLibraryWithInbox,
} from '@/test/components'
import { useAttachmentsStore } from '@/stores/attachments'
import { useNavigationStore } from '@/stores/navigation'
import { useSyncStore } from '@/stores/sync'
import SyncStatusButton from './SyncStatusButton.vue'

beforeEach(async () => {
  await startLibraryWithInbox()
})
afterEach(async () => {
  await useSyncStore().stop()
  await cleanUpLibraryTest()
  vi.restoreAllMocks()
})

const trigger = (wrapper: ReturnType<typeof mountWithStores>) => wrapper.get('button[aria-expanded]')

test('names the button after the state and opens the full indicator', async () => {
  const wrapper = mountWithStores(SyncStatusButton)

  expect(trigger(wrapper).attributes('aria-label')).toMatch(/^Sync status: /)
  expect(wrapper.find('[data-testid="sync-indicator"]').exists()).toBe(false)
  await trigger(wrapper).trigger('click')

  expect(wrapper.get('[data-testid="sync-indicator"]').text()).toContain('Not synced yet')
  expect(wrapper.find('button[aria-label="Sync now"]').exists()).toBe(true)
})

test('has a single live region, panel open or closed', async () => {
  const wrapper = mountWithStores(SyncStatusButton)
  expect(wrapper.findAll('[data-testid="sync-announcement"]')).toHaveLength(1)

  await trigger(wrapper).trigger('click')

  expect(wrapper.findAll('[data-testid="sync-announcement"]')).toHaveLength(1)
})

test('announces a trouble with the panel closed', async () => {
  vi.spyOn(syncApi, 'pull').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  await useSyncStore().start(TEST_USER_ID)
  await useSyncStore().waitForInitialSync()

  const wrapper = mountWithStores(SyncStatusButton)

  await vi.waitFor(() => expect(wrapper.get('[data-testid="sync-announcement"]').text()).toBe('Offline'), {
    timeout: 3000,
  })
})

test('marks and names the conflicts and the unsynced items', () => {
  useSyncStore().conflicts = [conflictFixture('copy')]
  useSyncStore().failures = [{ entity: 'notes', id: 'n1', reason: 'invalid', name: 'Plan' }]

  const wrapper = mountWithStores(SyncStatusButton)

  expect(wrapper.find('[data-testid="sync-status-attention"]').exists()).toBe(true)
  expect(trigger(wrapper).attributes('aria-label')).toMatch(/, 1 conflict, 1 item could not be synced$/)
})

test('marks and names the images that could not be sent', () => {
  useAttachmentsStore().failedUploads = [{ id: 'a1', filename: 'cat.webp', noteTitle: 'Plan' }]

  const wrapper = mountWithStores(SyncStatusButton)

  expect(wrapper.find('[data-testid="sync-status-attention"]').exists()).toBe(true)
  expect(trigger(wrapper).attributes('aria-label')).toMatch(/, 1 image could not be sent$/)
})

test('has no warning mark when nothing waits', () => {
  const wrapper = mountWithStores(SyncStatusButton)

  expect(wrapper.find('[data-testid="sync-status-attention"]').exists()).toBe(false)
})

test('showing the conflicts closes the panel', async () => {
  useSyncStore().conflicts = [conflictFixture('copy')]
  const wrapper = mountWithStores(SyncStatusButton)
  await trigger(wrapper).trigger('click')

  await wrapper.get('[data-testid="sync-conflicts"]').trigger('click')

  expect(useNavigationStore().view).toEqual({ kind: 'conflicts' })
  expect(wrapper.find('[data-testid="sync-indicator"]').exists()).toBe(false)
})

test('announces the images the server refused', async () => {
  useAttachmentsStore().failedUploads = [{ id: 'a1', filename: 'cat.webp', noteTitle: 'Plan' }]
  const wrapper = mountWithStores(SyncStatusButton)

  await vi.waitFor(
    () =>
      expect(wrapper.get('[data-testid="sync-announcement"]').text()).toMatch(/1 image could not be sent$/),
    { timeout: 3000 }
  )
})
