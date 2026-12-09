import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { columnBounds } from '@/helpers/layout'
import { stubScreen } from '@/test/media'
import { useLayoutStore } from './layout'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

test('starts a tablet with the sidebar folded on a first visit', () => {
  stubScreen(820)

  expect(useLayoutStore().columns.sidebar.collapsed).toBe(true)
})

test('keeps the stored choice of a tablet user', () => {
  stubScreen(820)
  localStorage.setItem('layout.columns', JSON.stringify({ sidebar: { width: 256, collapsed: false } }))

  expect(useLayoutStore().columns.sidebar.collapsed).toBe(false)
})

test('starts a desktop with every column shown', () => {
  stubScreen(1280)

  expect(useLayoutStore().columns.sidebar.collapsed).toBe(false)
})

test('resizes within bounds and toggles columns', async () => {
  const layout = useLayoutStore()

  layout.resize('sidebar', 5)
  layout.toggle('list')
  await nextTick()

  expect(layout.columns.sidebar.width).toBe(columnBounds.sidebar.min)
  expect(layout.columns.list.collapsed).toBe(true)
  expect(JSON.parse(localStorage.getItem('layout.columns') ?? '{}').list.collapsed).toBe(true)
})
