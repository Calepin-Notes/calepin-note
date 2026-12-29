import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { withSetup } from '@/test/components'
import { stubScreen } from '@/test/media'
import { useLayoutStore } from '@/stores/layout'
import { useColumnWidths } from './useColumnWidths'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test('gives the widths the user chose', () => {
  stubScreen(1280)
  useLayoutStore().resize('list', 400)

  const { result, wrapper } = withSetup(useColumnWidths)

  expect(result.columnWidth('list')).toBe(400)
  wrapper.unmount()
})

test('holds a column back in a narrow desktop window, without forgetting its width', () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubGlobal('innerWidth', 600)
  stubScreen(600)
  useLayoutStore().resize('list', 500)

  const { result, wrapper } = withSetup(useColumnWidths)

  expect(result.maxWidth('list')).toBe(260)
  expect(result.columnWidth('list')).toBe(260)
  expect(useLayoutStore().columns.list.width).toBe(500)
  wrapper.unmount()
})
