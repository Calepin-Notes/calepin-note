import { afterEach, beforeEach, expect, test } from 'vitest'
import { nextTick } from 'vue'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { useSearchStore } from '@/stores/search'
import NoteSearchField from './NoteSearchField.vue'

beforeEach(async () => {
  await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

test('types into the search query', async () => {
  const wrapper = mountWithStores(NoteSearchField)

  await wrapper.get('input').setValue('tag:home')

  expect(useSearchStore().query).toBe('tag:home')
  expect(wrapper.get('input').attributes('aria-label')).toBe('Search notes')
})

test('clears the query with Escape', async () => {
  const search = useSearchStore()
  search.query = 'launch'
  const wrapper = mountWithStores(NoteSearchField)

  await wrapper.get('input').trigger('keydown', { key: 'Escape' })

  expect(search.query).toBe('')
})

test('lets Escape through when the field is already empty', async () => {
  const wrapper = mountWithStores(NoteSearchField)
  const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, bubbles: true })

  wrapper.get('input').element.dispatchEvent(event)

  expect(event.defaultPrevented).toBe(false)
})

test('clears the query with the clear button, shown only with a query', async () => {
  const search = useSearchStore()
  const wrapper = mountWithStores(NoteSearchField)
  expect(wrapper.find('button').exists()).toBe(false)
  search.query = 'launch'
  await nextTick()

  await wrapper.get('button[aria-label="Clear search"]').trigger('click')

  expect(search.query).toBe('')
  expect(document.activeElement).toBe(wrapper.get('input').element)
})

test('takes the focus when asked to', async () => {
  const wrapper = mountWithStores(NoteSearchField)

  useSearchStore().focusSearch()
  await nextTick()

  expect(document.activeElement).toBe(wrapper.get('input').element)
})

test('takes the focus asked for before it was shown', async () => {
  useSearchStore().focusSearch()

  const wrapper = mountWithStores(NoteSearchField)
  await nextTick()

  expect(document.activeElement).toBe(wrapper.get('input').element)
  expect(useSearchStore().focusPending).toBe(false)
})

test('takes the focus again on a later request', async () => {
  const wrapper = mountWithStores(NoteSearchField)
  useSearchStore().focusSearch()
  await nextTick()
  ;(document.activeElement as HTMLElement | null)?.blur()

  useSearchStore().focusSearch()
  await nextTick()

  expect(document.activeElement).toBe(wrapper.get('input').element)
})
