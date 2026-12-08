import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { withSetup } from '@/test/components'
import { useStoragePersistence } from './useStoragePersistence'

function stubStorage(storage: Partial<StorageManager> | undefined): void {
  // happy-dom has no Storage API: defined per test, removed afterwards.
  Object.defineProperty(navigator, 'storage', { value: storage, configurable: true })
}

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  Reflect.deleteProperty(navigator, 'storage')
  vi.restoreAllMocks()
})

test('reads the persistence state and the space used once mounted', async () => {
  stubStorage({
    persisted: () => Promise.resolve(true),
    estimate: () => Promise.resolve({ usage: 10, quota: 100 }),
  })

  const { result } = withSetup(useStoragePersistence)
  expect(result.state.value).toBeNull()
  await flushPromises()

  expect(result.state.value).toBe('granted')
  expect(result.usage.value).toEqual({ usage: 10, quota: 100 })
})

test('reports an unsupported browser without failing', async () => {
  stubStorage(undefined)

  const { result } = withSetup(useStoragePersistence)
  await flushPromises()

  expect(result.state.value).toBe('unsupported')
  expect(result.usage.value).toBeNull()
})

test('asks again and shows the answer', async () => {
  const persist = vi.fn(() => Promise.resolve(true))
  stubStorage({ persisted: () => Promise.resolve(false), persist })
  const { result } = withSetup(useStoragePersistence)
  await flushPromises()
  expect(result.state.value).toBe('denied')

  const asking = result.request()
  expect(result.requesting.value).toBe(true)
  await asking

  expect(persist).toHaveBeenCalledOnce()
  expect(result.state.value).toBe('granted')
  expect(result.requesting.value).toBe(false)
})
