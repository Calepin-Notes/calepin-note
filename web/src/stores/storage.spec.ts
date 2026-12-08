import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { PERSIST_REQUESTED_KEY } from '@/helpers/storage_persistence'
import { useStorageStore } from './storage'

function stubStorage(storage: Partial<StorageManager> | undefined): void {
  // happy-dom has no Storage API: defined per test, removed afterwards.
  Object.defineProperty(navigator, 'storage', { value: storage, configurable: true })
}

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'storage')
  vi.restoreAllMocks()
})

test('asks once on the first launch and keeps the answer', async () => {
  const persist = vi.fn(() => Promise.resolve(true))
  stubStorage({ persisted: () => Promise.resolve(false), persist })
  const store = useStorageStore()

  await store.requestOnFirstLaunch()

  expect(persist).toHaveBeenCalledOnce()
  expect(store.state).toBe('granted')
  expect(localStorage.getItem(PERSIST_REQUESTED_KEY)).toBe('1')
})

test('never rejects when localStorage throws, and reads the state instead', async () => {
  const persist = vi.fn(() => Promise.resolve(true))
  stubStorage({ persisted: () => Promise.resolve(false), persist })
  vi.stubGlobal('localStorage', {
    getItem: () => {
      throw new DOMException('blocked', 'SecurityError')
    },
  })
  const store = useStorageStore()

  await expect(store.requestOnFirstLaunch()).resolves.toBeUndefined()

  expect(persist).not.toHaveBeenCalled()
  expect(store.state).toBe('denied')
})

test('a refresh made while the first-launch request runs shows its answer once it settles', async () => {
  let grant: (granted: boolean) => void = () => undefined
  let persisted = false
  stubStorage({
    persisted: () => Promise.resolve(persisted),
    persist: () => new Promise<boolean>((resolve) => (grant = resolve)),
  })
  const store = useStorageStore()
  void store.requestOnFirstLaunch()
  await flushPromises()

  const refreshing = store.refresh()
  await flushPromises()
  expect(store.state).toBeNull()
  persisted = true
  grant(true)
  await refreshing

  expect(store.state).toBe('granted')
})

test('shares one first-launch request between callers', async () => {
  const persist = vi.fn(() => Promise.resolve(true))
  stubStorage({ persisted: () => Promise.resolve(false), persist })
  const store = useStorageStore()

  await Promise.all([store.requestOnFirstLaunch(), store.requestOnFirstLaunch()])

  expect(persist).toHaveBeenCalledOnce()
})

test('asks again on demand and shows the answer', async () => {
  stubStorage({ persisted: () => Promise.resolve(false), persist: () => Promise.resolve(true) })
  const store = useStorageStore()

  const asking = store.request()
  expect(store.requesting).toBe(true)
  await asking

  expect(store.state).toBe('granted')
  expect(store.requesting).toBe(false)
})
