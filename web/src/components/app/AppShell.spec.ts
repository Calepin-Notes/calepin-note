import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import { useTemplatesStore } from '@/stores/templates'
import AppShell from './AppShell.vue'

beforeEach(async () => {
  await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

test('shows the three columns by default', () => {
  const wrapper = mountWithStores(AppShell)

  expect(wrapper.find('[data-testid="sidebar-column"]').exists()).toBe(true)
  expect(wrapper.find('[data-testid="list-column"]').exists()).toBe(true)
  expect(wrapper.find('section[aria-label="Note"]').exists()).toBe(true)
})

test('hides the sidebar', async () => {
  const wrapper = mountWithStores(AppShell)

  await wrapper.get('button[aria-label="Hide sidebar"]').trigger('click')

  expect(useLayoutStore().columns.sidebar.collapsed).toBe(true)
  expect(wrapper.find('[data-testid="sidebar-column"]').exists()).toBe(false)
  expect(wrapper.find('[role="separator"][aria-label="Resize sidebar"]').exists()).toBe(false)
})

test('shows the sidebar again', async () => {
  useLayoutStore().toggle('sidebar')
  const wrapper = mountWithStores(AppShell)

  await wrapper.get('button[aria-label="Show sidebar"]').trigger('click')

  expect(useLayoutStore().columns.sidebar.collapsed).toBe(false)
  expect(wrapper.find('[data-testid="sidebar-column"]').exists()).toBe(true)
})

test('hides the note list', async () => {
  const wrapper = mountWithStores(AppShell)

  await wrapper.get('button[aria-label="Hide note list"]').trigger('click')

  expect(useLayoutStore().columns.list.collapsed).toBe(true)
  expect(wrapper.find('[data-testid="list-column"]').exists()).toBe(false)
})

test('shows the note list again', async () => {
  useLayoutStore().toggle('list')
  const wrapper = mountWithStores(AppShell)

  await wrapper.get('button[aria-label="Show note list"]').trigger('click')

  expect(useLayoutStore().columns.list.collapsed).toBe(false)
  expect(wrapper.find('[data-testid="list-column"]').exists()).toBe(true)
})

test('resizes the sidebar from its separator', async () => {
  const wrapper = mountWithStores(AppShell)
  const before = useLayoutStore().columns.sidebar.width

  await wrapper
    .get('[role="separator"][aria-label="Resize sidebar"]')
    .trigger('keydown', { key: 'ArrowRight' })

  expect(useLayoutStore().columns.sidebar.width).toBeGreaterThan(before)
})

test('distraction-free mode hides the sidebar and the list, then brings them back', async () => {
  const wrapper = mountWithStores(AppShell)

  useEditorStore().toggleFocusMode()
  await wrapper.vm.$nextTick()
  expect(wrapper.find('[data-testid="sidebar-column"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="list-column"]').exists()).toBe(false)
  expect(useLayoutStore().columns.sidebar.collapsed).toBe(false)

  useEditorStore().toggleFocusMode()
  await wrapper.vm.$nextTick()
  expect(wrapper.find('[data-testid="sidebar-column"]').exists()).toBe(true)
})

test('closes the template picker when the notes screen goes away', () => {
  const wrapper = mountWithStores(AppShell)
  useTemplatesStore().openPicker()

  wrapper.unmount()

  expect(useTemplatesStore().pickerOpen).toBe(false)
})
