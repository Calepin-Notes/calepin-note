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

/** Starts syncing against a pull failing with `error`, until the first cycle ends. */
async function failWith(error: Error) {
  vi.mocked(syncApi.pull).mockRejectedValue(error)
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  await eventually(() => expect(sync.problem).not.toBeNull())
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

test('says another account signed in in this browser, distinct from an expired session', async () => {
  await failWith(new ApiError(409, 'E_SESSION_USER_MISMATCH'))
  const wrapper = mountWithStores(SyncProblemAlert)
  await eventually(() => expect(wrapper.find('[data-testid="sync-problem"]').exists()).toBe(true))

  expect(wrapper.text()).toContain('Another account signed in in this browser')
  expect(wrapper.text()).not.toContain('Your session has expired')
  await wrapper.get('button').trigger('click')

  expect(wrapper.emitted('reconnect')).toHaveLength(1)
})

test('says the local storage failed after a local error, and retries', async () => {
  await failWith(new Error('QuotaExceededError'))
  const wrapper = mountWithStores(SyncProblemAlert)
  await eventually(() => expect(wrapper.find('[data-testid="sync-problem"]').exists()).toBe(true))

  expect(wrapper.text()).toContain('storage on this device')
  expect(wrapper.get('button').text()).toBe('Retry')
})

test('a server error can be hidden, until sync fails for another reason', async () => {
  await failWith(new ApiError(500, 'E_UNKNOWN'))
  const wrapper = mountWithStores(SyncProblemAlert)
  const card = () => wrapper.find('[data-testid="sync-problem"]')
  await eventually(() => expect(card().exists()).toBe(true))

  await wrapper.get('button[aria-label="Hide this message"]').trigger('click')
  expect(card().exists()).toBe(false)

  vi.mocked(syncApi.pull).mockRejectedValue(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))
  await useSyncStore().syncNow()
  await eventually(() => expect(wrapper.text()).toContain('Your session has expired'))
})

test('an expired session cannot be hidden: signing in again is only offered here', async () => {
  await failWith(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))
  const wrapper = mountWithStores(SyncProblemAlert)
  await eventually(() => expect(wrapper.find('[data-testid="sync-problem"]').exists()).toBe(true))

  expect(wrapper.find('button[aria-label="Hide this message"]').exists()).toBe(false)
})
