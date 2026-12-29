import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { stubScreen } from '@/test/media'
import { startTestLibrary } from '@/test/library'
import { useEditorStore } from './editor'
import { useLayoutStore } from './layout'
import { useLibraryStore } from './library'
import { useTourStore } from './tour'

beforeEach(() => startTestLibrary())
afterEach(async () => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await useLibraryStore().stop()
})

test('is not shown until it starts', () => {
  const tour = useTourStore()

  expect(tour.active).toBe(false)
  expect(tour.step).toBeNull()
})

test('starts at the first of the eight steps on a wide screen', () => {
  stubScreen(1280)
  const tour = useTourStore()

  tour.start()

  expect(tour.active).toBe(true)
  expect(tour.layout).toBe('wide')
  expect(tour.steps).toHaveLength(8)
  expect(tour.step?.id).toBe('newNote')
  expect(tour.isFirst).toBe(true)
})

test('uses the shorter list on a phone', () => {
  stubScreen(390)
  const tour = useTourStore()

  tour.start()

  expect(tour.layout).toBe('phone')
  expect(tour.steps.map((step) => step.id)).toEqual(['newNotebook', 'tags', 'agents', 'newNote', 'search'])
})

test('goes forward and back, never before the first step', () => {
  const tour = useTourStore()
  tour.start('wide')

  tour.back()
  expect(tour.index).toBe(0)
  tour.next()
  tour.next()
  expect(tour.step?.id).toBe('search')
  tour.back()

  expect(tour.step?.id).toBe('newNotebook')
  expect(tour.isFirst).toBe(false)
})

test('"next" on the last step ends the tour', () => {
  const tour = useTourStore()
  tour.start('phone')
  tour.steps.slice(1).map(() => tour.next())
  expect(tour.isLast).toBe(true)

  tour.next()

  expect(tour.active).toBe(false)
  expect(tour.step).toBeNull()
})

test('stops when skipped, and starts again from the first step', () => {
  const tour = useTourStore()
  tour.start('wide')
  tour.next()

  tour.stop()
  expect(tour.active).toBe(false)
  tour.start('wide')

  expect(tour.index).toBe(0)
})

test('never stays open for another account', async () => {
  const tour = useTourStore()
  tour.start('wide')

  await useLibraryStore().stop()

  expect(tour.active).toBe(false)
})

test('reveals the columns folded away and leaves focus mode', () => {
  const layout = useLayoutStore()
  const editor = useEditorStore()
  layout.toggle('sidebar')
  layout.toggle('list')
  editor.focusMode = true

  useTourStore().revealColumns()

  expect(layout.columns.sidebar.collapsed).toBe(false)
  expect(layout.columns.list.collapsed).toBe(false)
  expect(editor.focusMode).toBe(false)
})

test('leaves the columns already shown as they are', () => {
  const layout = useLayoutStore()

  useTourStore().revealColumns()

  expect(layout.columns.sidebar.collapsed).toBe(false)
  expect(layout.columns.list.collapsed).toBe(false)
})

test('in a narrow desktop window, reveals the column of each step', () => {
  vi.stubEnv('MODE', 'desktop')
  stubScreen(700)
  const layout = useLayoutStore()
  const tour = useTourStore()
  tour.start()

  tour.revealColumns()
  expect(layout.isCollapsed('list')).toBe(false)
  tour.next()
  tour.revealColumns()

  expect(tour.step?.pane).toBe('sidebar')
  expect(layout.isCollapsed('sidebar')).toBe(false)
})
