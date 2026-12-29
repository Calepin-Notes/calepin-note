import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mountWithStores } from '@/test/components'
import { stubScreen } from '@/test/media'
import { useLayoutStore } from '@/stores/layout'
import StartupColumns from './StartupColumns.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test('draws the sidebar and the list at their widths, and says the app is loading', () => {
  stubScreen(1280)
  useLayoutStore().resize('list', 400)

  const wrapper = mountWithStores(StartupColumns)

  const columns = wrapper.findAll('[data-testid="startup-column"]')
  expect(columns.map((column) => column.attributes('style'))).toEqual(['--width: 240px;', '--width: 400px;'])
  expect(wrapper.get('[role="status"]').text()).toBe('Loading…')
  expect(wrapper.find('img').exists()).toBe(true)
})

test('leaves out a folded column', () => {
  stubScreen(1280)
  useLayoutStore().toggle('sidebar')

  expect(mountWithStores(StartupColumns).findAll('[data-testid="startup-column"]')).toHaveLength(1)
})

test('draws one column on a phone, without a second logo under the header', () => {
  stubScreen(390)

  const wrapper = mountWithStores(StartupColumns)

  expect(wrapper.findAll('[data-testid="startup-column"]')).toHaveLength(1)
  expect(wrapper.find('img').exists()).toBe(false)
})

test('draws the list alone beside the note in a narrow desktop window, as wide as it will be', () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubGlobal('innerWidth', 600)
  stubScreen(600)
  useLayoutStore().resize('list', 500)

  const columns = mountWithStores(StartupColumns).findAll('[data-testid="startup-column"]')

  expect(columns.map((column) => column.attributes('style'))).toEqual(['--width: 260px;'])
})
