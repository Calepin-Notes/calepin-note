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
  vi.unstubAllEnvs()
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

test('folds and unfolds sidebar sections, kept on the device', async () => {
  const layout = useLayoutStore()

  layout.toggleSection('tags')
  layout.toggleSection('statuses')
  layout.toggleSection('statuses')
  await nextTick()

  expect(layout.isSectionCollapsed('tags')).toBe(true)
  expect(layout.isSectionCollapsed('statuses')).toBe(false)
  expect(JSON.parse(localStorage.getItem('layout.collapsedSections') ?? '[]')).toEqual(['tags'])
})

test('ignores a damaged list of folded sections', () => {
  localStorage.setItem('layout.collapsedSections', '{"tags":true}')

  expect(useLayoutStore().isSectionCollapsed('tags')).toBe(false)
})

test("the open note's details are folded at first, then as the user left them", async () => {
  expect(useLayoutStore().noteDetailsOpen).toBe(false)
  useLayoutStore().noteDetailsOpen = true
  await nextTick()

  setActivePinia(createPinia())

  expect(useLayoutStore().noteDetailsOpen).toBe(true)
})

test('a narrow desktop window shows the list, or the sidebar in its place', () => {
  vi.stubEnv('MODE', 'desktop')
  stubScreen(700)
  const layout = useLayoutStore()
  const folded = () => ({ sidebar: layout.isCollapsed('sidebar'), list: layout.isCollapsed('list') })
  expect(folded()).toEqual({ sidebar: true, list: false })

  layout.toggle('sidebar')
  expect(folded()).toEqual({ sidebar: false, list: true })
  layout.toggle('sidebar')
  expect(folded()).toEqual({ sidebar: true, list: false })
  layout.toggle('list')
  expect(folded()).toEqual({ sidebar: true, list: true })
  layout.show('list')
  expect(folded()).toEqual({ sidebar: true, list: false })
})

test('a wider desktop window gets its own columns back', async () => {
  vi.stubEnv('MODE', 'desktop')
  const screen = stubScreen(1280)
  const layout = useLayoutStore()
  layout.toggle('list')

  screen.resize(700)
  await nextTick()
  layout.toggle('sidebar')
  screen.resize(1280)
  await nextTick()

  expect(layout.isCollapsed('sidebar')).toBe(false)
  expect(layout.isCollapsed('list')).toBe(true)
})

test('a first launch in a narrow desktop window does not fold the sidebar of the wider one', () => {
  vi.stubEnv('MODE', 'desktop')
  stubScreen(700)

  expect(useLayoutStore().columns.sidebar.collapsed).toBe(false)
})
