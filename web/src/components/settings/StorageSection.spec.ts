import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { buttonByText, mountWithStores } from '@/test/components'
import StorageSection from './StorageSection.vue'

function stubStorage(storage: Partial<StorageManager> | undefined): void {
  // happy-dom has no Storage API: defined per test, removed afterwards.
  Object.defineProperty(navigator, 'storage', { value: storage, configurable: true })
}

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  Reflect.deleteProperty(navigator, 'storage')
  vi.restoreAllMocks()
})

const stateText = (wrapper: ReturnType<typeof mountWithStores>) =>
  wrapper.get('[data-testid="storage-persistence-state"]').text()

test('shows a loading state before the browser answers', () => {
  stubStorage({ persisted: () => new Promise(() => undefined) })

  const wrapper = mountWithStores(StorageSection)

  expect(wrapper.get('[data-testid="storage-persistence"]').text()).toContain('Loading…')
})

test('shows granted persistent storage and the space used, without a retry button', async () => {
  stubStorage({
    persisted: () => Promise.resolve(true),
    estimate: () => Promise.resolve({ usage: 1_500_000, quota: 2_000_000_000 }),
  })

  const wrapper = mountWithStores(StorageSection)
  await flushPromises()

  expect(wrapper.get('h2').text()).toBe('Storage and offline')
  expect(stateText(wrapper)).toBe('Granted')
  expect(wrapper.text()).toContain('will not delete your local notes')
  expect(wrapper.get('[data-testid="storage-usage"]').text()).toBe('1.5 MB of 2 GB available')
  expect(wrapper.findAll('button').map((button) => button.text())).not.toContain('Ask again')
})

test('explains a refusal and asks again on demand', async () => {
  const persist = vi.fn(() => Promise.resolve(true))
  stubStorage({ persisted: () => Promise.resolve(false), persist })
  const wrapper = mountWithStores(StorageSection)
  await flushPromises()
  expect(stateText(wrapper)).toBe('Not granted')
  expect(wrapper.text()).toContain('only changes not synced yet would be lost')

  await buttonByText(wrapper, 'Ask again').trigger('click')
  await flushPromises()

  expect(persist).toHaveBeenCalledOnce()
  expect(stateText(wrapper)).toBe('Granted')
})

test('tells when the browser has no Storage API, with an unknown usage', async () => {
  stubStorage(undefined)

  const wrapper = mountWithStores(StorageSection)
  await flushPromises()

  expect(stateText(wrapper)).toBe('Not supported')
  expect(wrapper.get('[data-testid="storage-usage"]').text()).toBe('Unknown in this browser')
  expect(wrapper.findAll('button').map((button) => button.text())).not.toContain('Ask again')
})

test('offers the export of all notes', async () => {
  stubStorage(undefined)

  const wrapper = mountWithStores(StorageSection)
  await flushPromises()

  expect(wrapper.text()).toContain('Export all notes')
  expect(wrapper.find('[data-testid="export-all"]').exists()).toBe(true)
})

test('offers the full export from the server next to it', async () => {
  stubStorage(undefined)

  const wrapper = mountWithStores(StorageSection)
  await flushPromises()

  expect(wrapper.get('[data-testid="export-server"]').text()).toBe('Download full export (server)')
})
