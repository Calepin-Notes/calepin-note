import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { useSyncStore } from '@/stores/sync'
import SyncFailures from './SyncFailures.vue'

beforeEach(async () => {
  await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

const failures = [
  { entity: 'notebooks' as const, id: 'nb', reason: 'invalid' as const, name: 'Work' },
  { entity: 'note_tags' as const, id: 'l1', reason: 'request' as const, name: 'Plan' },
]

test('renders nothing while every entity is synced', () => {
  const wrapper = mountWithStores(SyncFailures)

  expect(wrapper.find('[data-testid="sync-failures"]').exists()).toBe(false)
})

test('shows the count in a collapsed button tied to the list', () => {
  useSyncStore().failures = failures
  const wrapper = mountWithStores(SyncFailures)

  const button = wrapper.get('button')
  const list = wrapper.get(`#${button.attributes('aria-controls')}`)
  expect(button.text()).toBe('2 items could not be synced')
  expect(button.attributes('aria-expanded')).toBe('false')
  expect(list.isVisible()).toBe(false)
})

test('opens the list with the kind and name of each entity, then closes it', async () => {
  useSyncStore().failures = failures
  const wrapper = mountWithStores(SyncFailures)
  const button = wrapper.get('button')

  await button.trigger('click')
  const items = wrapper.findAll('[data-testid="sync-failure"]').map((item) => item.text())
  await button.trigger('click')

  expect(items).toEqual(['Notebook: Work', 'Tag on a note: Plan'])
  expect(button.attributes('aria-expanded')).toBe('false')
})

test('uses the singular for one entity', () => {
  useSyncStore().failures = failures.slice(0, 1)
  const wrapper = mountWithStores(SyncFailures)

  expect(wrapper.get('button').text()).toBe('1 item could not be synced')
})

test('the list takes the focus, so that the keyboard can scroll it', () => {
  useSyncStore().failures = failures
  const list = mountWithStores(SyncFailures).get('ul')

  expect(list.attributes('tabindex')).toBe('0')
  expect(list.attributes('aria-label')).toBe('2 items could not be synced')
})
