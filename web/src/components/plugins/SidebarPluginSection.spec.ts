import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { mountWithStores } from '@/test/components'
import { testCodeMirror } from '@/test/plugins'
import { createPluginApi } from '@/plugins/api'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import SidebarPluginSection from './SidebarPluginSection.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.restoreAllMocks()
})

function addSection(items: () => unknown, choose: (id: string) => unknown = () => undefined) {
  const registry = usePluginRegistryStore()
  createPluginApi({ id: 'p', name: 'P', version: '1' }, registry.host, testCodeMirror).ui.addSidebarSection({
    id: 'recent',
    title: 'Recent',
    items,
    choose,
  })
  const section = registry.sidebarSections[0]
  if (!section) throw new Error('no section')
  return mountWithStores(SidebarPluginSection, { section })
}

test("lists the section's entries under its title", () => {
  const wrapper = addSection(() => [
    { id: 'a', label: 'Alpha' },
    { id: 'b', label: 'Beta' },
  ])

  expect(wrapper.get('h2').text()).toBe('Recent')
  expect(wrapper.findAll('li').map((item) => item.text())).toEqual(['Alpha', 'Beta'])
})

test('hands a chosen entry back to the plugin', async () => {
  const choose = vi.fn()
  const wrapper = addSection(() => [{ id: 'a', label: 'Alpha' }], choose)

  await wrapper.get('li button').trigger('click')

  expect(choose).toHaveBeenCalledWith('a')
})

test('reads the entries again when the section is unfolded', async () => {
  const items = vi.fn(() => [{ id: 'a', label: 'Alpha' }])
  const wrapper = addSection(items)

  await wrapper.get('h2 button').trigger('click')
  await wrapper.get('h2 button').trigger('click')
  await nextTick()

  expect(items).toHaveBeenCalledTimes(2)
})

test('shows an empty section when the plugin throws', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)

  const wrapper = addSection(() => {
    throw new Error('broken')
  })

  expect(wrapper.text()).toContain('Nothing to show.')
})
