import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import type { RegisterSWOptions } from 'virtual:pwa-register/vue'
import { withSetup } from '@/test/components'
import { loadWithRetry, RETRY_DELAYS_MS } from '@/helpers/load_with_retry'
import { useLibraryStore } from '@/stores/library'
import { UPDATE_CHECK_INTERVAL_MS, useAppUpdate } from './useAppUpdate'

const pwa = vi.hoisted(() => ({
  options: {} as RegisterSWOptions,
  updateServiceWorker: (() => Promise.resolve()) as () => Promise<void>,
}))

vi.mock('virtual:pwa-register/vue', async () => {
  const { ref: vueRef } = await import('vue')
  return {
    useRegisterSW: (options: RegisterSWOptions) => {
      pwa.options = options
      return {
        needRefresh: vueRef(true),
        offlineReady: vueRef(false),
        updateServiceWorker: () => pwa.updateServiceWorker(),
      }
    },
  }
})

let locationReload = vi.fn()

beforeEach(() => {
  setActivePinia(createPinia())
  pwa.updateServiceWorker = vi.fn(() => Promise.resolve())
  locationReload = vi.fn()
  vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload: locationReload })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('saves the drafts, then activates the new version', async () => {
  const flush = vi.spyOn(useLibraryStore(), 'flushPending').mockResolvedValue()
  const { result } = withSetup(useAppUpdate)

  await result.reload()

  expect(flush).toHaveBeenCalledOnce()
  expect(pwa.updateServiceWorker).toHaveBeenCalledOnce()
  expect(result.failed.value).toBe(false)
  expect(result.reloading.value).toBe(false)
})

test('does not activate the new version when the draft cannot be saved, and says so', async () => {
  vi.spyOn(useLibraryStore(), 'flushPending').mockRejectedValue(new Error('quota'))
  const { result } = withSetup(useAppUpdate)

  await expect(result.reload()).resolves.toBeUndefined()

  expect(pwa.updateServiceWorker).not.toHaveBeenCalled()
  expect(result.failed.value).toBe(true)
  expect(result.reloading.value).toBe(false)
})

test('a failed activation never rejects and frees the button', async () => {
  vi.spyOn(useLibraryStore(), 'flushPending').mockResolvedValue()
  pwa.updateServiceWorker = vi.fn(() => Promise.reject(new Error('gone')))
  const { result } = withSetup(useAppUpdate)

  await expect(result.reload()).resolves.toBeUndefined()

  expect(result.failed.value).toBe(true)
  expect(result.reloading.value).toBe(false)
})

test('clears the error on the next attempt', async () => {
  vi.spyOn(useLibraryStore(), 'flushPending').mockRejectedValueOnce(new Error('quota')).mockResolvedValue()
  const { result } = withSetup(useAppUpdate)
  await result.reload()

  await result.reload()

  expect(result.failed.value).toBe(false)
  expect(pwa.updateServiceWorker).toHaveBeenCalledOnce()
})

test('reloads the page once the drafts are saved', async () => {
  vi.spyOn(useLibraryStore(), 'flushPending').mockResolvedValue()
  const { result } = withSetup(useAppUpdate)
  await result.reload()

  pwa.options.onNeedReload?.()
  await flushPromises()

  expect(locationReload).toHaveBeenCalledOnce()
})

test('never reloads the page when the drafts could not be saved', async () => {
  vi.spyOn(useLibraryStore(), 'flushPending').mockResolvedValueOnce().mockRejectedValue(new Error('quota'))
  const { result } = withSetup(useAppUpdate)
  await result.reload()

  pwa.options.onNeedReload?.()
  await flushPromises()

  expect(locationReload).not.toHaveBeenCalled()
  expect(result.failed.value).toBe(true)
})

test('stops checking for new versions once its scope is disposed', () => {
  vi.useFakeTimers()
  const update = vi.fn(() => Promise.resolve())
  const { wrapper } = withSetup(useAppUpdate)
  pwa.options.onRegisteredSW?.('/sw.js', { update } as unknown as ServiceWorkerRegistration)
  vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS)
  expect(update).toHaveBeenCalledOnce()

  wrapper.unmount()
  vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS * 3)

  expect(update).toHaveBeenCalledOnce()
})

test('skips the hourly check while offline', () => {
  vi.useFakeTimers()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const update = vi.fn(() => Promise.resolve())
  withSetup(useAppUpdate)
  pwa.options.onRegisteredSW?.('/sw.js', { update } as unknown as ServiceWorkerRegistration)

  vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS)

  expect(update).not.toHaveBeenCalled()
})

test('a version activated by another tab says so, and leaves this one open', async () => {
  const { result } = withSetup(useAppUpdate)

  pwa.options.onNeedReload?.()
  await flushPromises()

  expect(result.updatedElsewhere.value).toBe(true)
  expect(locationReload).not.toHaveBeenCalled()
})

test('reloads on the version activated by another tab, once the drafts are saved', async () => {
  const flush = vi.spyOn(useLibraryStore(), 'flushPending').mockResolvedValue()
  const { result } = withSetup(useAppUpdate)
  pwa.options.onNeedReload?.()

  await result.reload()

  expect(flush).toHaveBeenCalledOnce()
  expect(locationReload).toHaveBeenCalledOnce()
  expect(pwa.updateServiceWorker).not.toHaveBeenCalled()
})

/** The browser's side of the workers: `controller` runs the page, `change` puts another one in charge. */
function fakeWorkers(controller: object | null) {
  const workers = Object.assign(new EventTarget(), { controller })
  vi.stubGlobal('navigator', Object.create(navigator, { serviceWorker: { value: workers } }))
  return { change: () => workers.dispatchEvent(new Event('controllerchange')) }
}

test('hears of the change from the browser when the plugin says nothing', () => {
  const workers = fakeWorkers({})
  const { result } = withSetup(useAppUpdate)

  workers.change()

  expect(result.updatedElsewhere.value).toBe(true)
})

test('the very first worker taking over is no update, the next one is', () => {
  const workers = fakeWorkers(null)
  const { result } = withSetup(useAppUpdate)

  workers.change()
  expect(result.updatedElsewhere.value).toBe(false)
  workers.change()

  expect(result.updatedElsewhere.value).toBe(true)
})

/** A file of the old version, gone from the server and from the worker. */
async function missFile(): Promise<void> {
  vi.useFakeTimers()
  const loaded = expect(loadWithRetry(() => Promise.reject(new TypeError('No file')))).rejects.toThrow()
  await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS.reduce((total, delay) => total + delay, 0))
  await loaded
}

test('a part of the app that cannot load asks for a reload', async () => {
  const { result } = withSetup(useAppUpdate)

  await missFile()

  expect(result.partMissing.value).toBe(true)
  expect(locationReload).not.toHaveBeenCalled()
})

test('asks for no reload offline, where it would lose the app', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const { result } = withSetup(useAppUpdate)

  await missFile()

  expect(result.partMissing.value).toBe(false)
})
