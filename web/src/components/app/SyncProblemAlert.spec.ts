import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { syncApi } from '@/api/sync'
import { ApiError } from '@/api/errors'
import { TEST_USER_ID } from '@/db/test_database'
import { cleanUpLibraryTest, mountWithStores } from '@/test/components'
import { eventually, startTestLibrary } from '@/test/library'
import { useSyncStore } from '@/stores/sync'
import SyncProblemAlert from './SyncProblemAlert.vue'

beforeEach(async () => {
  vi.restoreAllMocks()
  vi.spyOn(syncApi, 'push').mockResolvedValue({ results: [] })
  vi.spyOn(syncApi, 'pull').mockResolvedValue({ changes: [], next_seq: 0, has_more: false })
  await startTestLibrary()
})
afterEach(async () => {
  await useSyncStore().stop()
  await cleanUpLibraryTest()
})

async function failWith(error: ApiError) {
  vi.mocked(syncApi.pull).mockRejectedValue(error)
  await useSyncStore().start(TEST_USER_ID)
  await useSyncStore().waitForInitialSync()
}

test('shows nothing while sync works', async () => {
  await useSyncStore().start(TEST_USER_ID)
  await useSyncStore().waitForInitialSync()

  const wrapper = mountWithStores(SyncProblemAlert)

  expect(wrapper.find('[data-testid="sync-problem"]').exists()).toBe(false)
})

test('shows nothing offline (the indicator says it)', async () => {
  await failWith(new ApiError(0, 'E_NETWORK'))

  const wrapper = mountWithStores(SyncProblemAlert)

  expect(wrapper.find('[data-testid="sync-problem"]').exists()).toBe(false)
})

test('asks to sign in again after an expired session', async () => {
  await failWith(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))
  const wrapper = mountWithStores(SyncProblemAlert)
  await eventually(() => expect(wrapper.find('[data-testid="sync-problem"]').exists()).toBe(true))

  expect(wrapper.text()).toContain('Your session has expired')
  await wrapper.get('button').trigger('click')

  expect(wrapper.emitted('reconnect')).toHaveLength(1)
})

test('retries after a server error', async () => {
  await failWith(new ApiError(500, 'E_UNKNOWN'))
  const wrapper = mountWithStores(SyncProblemAlert)
  await eventually(() => expect(wrapper.find('[data-testid="sync-problem"]').exists()).toBe(true))
  const syncNow = vi.spyOn(useSyncStore(), 'syncNow').mockResolvedValue('synced')

  await wrapper.get('button').trigger('click')

  expect(wrapper.get('button').text()).toBe('Retry')
  expect(syncNow).toHaveBeenCalledOnce()
})
