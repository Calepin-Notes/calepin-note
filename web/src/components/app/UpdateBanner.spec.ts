import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import type { RegisterSWOptions } from 'virtual:pwa-register/vue'
import { buttonByText, mountWithStores } from '@/test/components'
import { loadWithRetry } from '@/helpers/load_with_retry'
import { useLibraryStore } from '@/stores/library'
import { UPDATE_CHECK_INTERVAL_MS } from '@/composables/useAppUpdate'
import UpdateBanner from './UpdateBanner.vue'

const pwa = vi.hoisted(() => ({
  needRefresh: null as unknown as { value: boolean },
  offlineReady: null as unknown as { value: boolean },
  updateServiceWorker: (() => Promise.resolve()) as (reload?: boolean) => Promise<void>,
  options: {} as RegisterSWOptions,
}))

vi.mock('virtual:pwa-register/vue', () => ({
  useRegisterSW: (options: RegisterSWOptions) => {
    pwa.options = options
    return {
      needRefresh: pwa.needRefresh,
      offlineReady: pwa.offlineReady,
      updateServiceWorker: (reload?: boolean) => pwa.updateServiceWorker(reload),
    }
  },
}))

beforeEach(() => {
  setActivePinia(createPinia())
  pwa.needRefresh = ref(false)
  pwa.offlineReady = ref(false)
  pwa.updateServiceWorker = vi.fn(() => Promise.resolve())
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test('shows nothing but an empty live region while there is no update', () => {
  const wrapper = mountWithStores(UpdateBanner)

  const region = wrapper.get('[data-testid="app-update"]')
  expect(region.attributes()).toMatchObject({ role: 'status', 'aria-live': 'polite' })
  expect(region.text()).toBe('')
})

test('offers to reload when a new version waits', async () => {
  const wrapper = mountWithStores(UpdateBanner)

  pwa.needRefresh.value = true
  await flushPromises()

  expect(wrapper.text()).toContain('A new version is available.')
  expect(buttonByText(wrapper, 'Reload').attributes('type')).toBe('button')
})

test('saves the open draft before activating the new version', async () => {
  pwa.needRefresh.value = true
  const flush = vi.spyOn(useLibraryStore(), 'flushPending').mockResolvedValue()
  const wrapper = mountWithStores(UpdateBanner)

  await buttonByText(wrapper, 'Reload').trigger('click')
  await flushPromises()

  expect(flush).toHaveBeenCalledOnce()
  expect(pwa.updateServiceWorker).toHaveBeenCalledOnce()
  expect(flush.mock.invocationCallOrder[0]).toBeLessThan(
    vi.mocked(pwa.updateServiceWorker).mock.invocationCallOrder[0] ?? 0
  )
})

test('never reloads on its own: the reload waits for the drafts to be saved', async () => {
  let saved = (): void => undefined
  vi.spyOn(useLibraryStore(), 'flushPending')
    .mockResolvedValueOnce()
    .mockReturnValue(new Promise((resolve) => (saved = resolve)))
  const reload = vi.fn()
  vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload })
  pwa.needRefresh.value = true
  const wrapper = mountWithStores(UpdateBanner)
  await buttonByText(wrapper, 'Reload').trigger('click')
  await flushPromises()

  pwa.options.onNeedReload?.()
  await flushPromises()
  expect(reload).not.toHaveBeenCalled()
  saved()
  await flushPromises()

  expect(reload).toHaveBeenCalledOnce()
})

test('tells once that the app works offline, and can be dismissed', async () => {
  pwa.offlineReady.value = true
  const wrapper = mountWithStores(UpdateBanner)

  expect(wrapper.text()).toContain('The app is ready to work offline.')
  await wrapper.get('button[aria-label="Dismiss"]').trigger('click')

  expect(wrapper.get('[data-testid="app-update"]').text()).toBe('')
})

test('prefers the update notice over the offline-ready one', () => {
  pwa.needRefresh.value = true
  pwa.offlineReady.value = true

  const wrapper = mountWithStores(UpdateBanner)

  expect(wrapper.text()).toContain('A new version is available.')
  expect(wrapper.text()).not.toContain('ready to work offline')
})

test('checks for a new version every hour while online', () => {
  vi.useFakeTimers()
  const update = vi.fn(() => Promise.resolve())
  mountWithStores(UpdateBanner)

  pwa.options.onRegisteredSW?.('/sw.js', { update } as unknown as ServiceWorkerRegistration)
  vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS)

  expect(update).toHaveBeenCalledOnce()
})

test('tolerates a worker that did not register', () => {
  mountWithStores(UpdateBanner)

  expect(() => pwa.options.onRegisteredSW?.('/sw.js', undefined)).not.toThrow()
})

test('keeps the banner with a translated error when the draft cannot be saved', async () => {
  pwa.needRefresh.value = true
  vi.spyOn(useLibraryStore(), 'flushPending').mockRejectedValue(new Error('quota'))
  const wrapper = mountWithStores(UpdateBanner)

  await buttonByText(wrapper, 'Reload').trigger('click')
  await flushPromises()

  expect(pwa.updateServiceWorker).not.toHaveBeenCalled()
  expect(wrapper.get('[data-testid="app-update-error"]').text()).toContain('could not be saved')
  expect(buttonByText(wrapper, 'Reload').attributes('disabled')).toBeUndefined()
})

test('says that another tab moved to the new version', async () => {
  pwa.needRefresh.value = true
  const wrapper = mountWithStores(UpdateBanner)

  pwa.options.onNeedReload?.()
  await flushPromises()

  expect(wrapper.text()).toContain('updated in another tab')
  expect(buttonByText(wrapper, 'Reload').exists()).toBe(true)
})

test('asks for a reload when a part of the app is missing, unless the startup screen does', async () => {
  vi.useFakeTimers()
  const wrapper = mountWithStores(UpdateBanner, { starting: true })
  const loaded = expect(loadWithRetry(() => Promise.reject(new TypeError('No file')))).rejects.toThrow()
  await vi.runAllTimersAsync()
  await loaded
  expect(wrapper.text()).toBe('')

  await wrapper.setProps({ starting: false })

  expect(wrapper.text()).toContain('could not be loaded')
})
