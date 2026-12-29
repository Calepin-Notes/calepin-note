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

test('is one tab stop, moved with the arrows, Home, End and typed letters', async () => {
  const wrapper = addSection(() => [
    { id: 'a', label: 'Alpha' },
    { id: 'b', label: 'Beta' },
    { id: 'g', label: 'Gamma' },
  ])
  const buttons = wrapper.findAll<HTMLElement>('li button')
  const stops = () => buttons.filter((button) => button.attributes('tabindex') !== '-1').map((b) => b.text())
  const focused = () => document.activeElement?.textContent
  const press = (key: string) =>
    buttons.find((button) => button.element === document.activeElement)?.trigger('keydown', { key })
  expect(stops()).toEqual(['Alpha'])
  buttons[0]?.element.focus()

  const moves: [string, string][] = [
    ['ArrowUp', 'Alpha'],
    ['ArrowDown', 'Beta'],
    ['End', 'Gamma'],
    ['ArrowDown', 'Gamma'],
    ['Home', 'Alpha'],
    ['g', 'Gamma'],
  ]
  for (const [key, label] of moves) {
    await press(key)
    expect(focused(), key).toBe(label)
    expect(stops(), key).toEqual([label])
  }
})

test('names its list after the section and says how to browse it', () => {
  const list = addSection(() => [{ id: 'a', label: 'Alpha' }]).get('ul')

  expect(list.attributes('aria-label')).toBe('Recent')
  const hint = document.getElementById(list.attributes('aria-describedby') ?? '')
  expect(hint?.textContent).toBe('Up and Down to browse')
})

test('keeps one tab stop when the focused entry is no longer listed', async () => {
  const items = vi.fn(() => [
    { id: 'a', label: 'Alpha' },
    { id: 'b', label: 'Beta' },
  ])
  const wrapper = addSection(items)
  wrapper.findAll<HTMLElement>('li button')[1]?.element.focus()
  items.mockReturnValue([
    { id: 'a', label: 'Alpha' },
    { id: 'c', label: 'Gamma' },
  ])

  await wrapper.get('h2 button').trigger('click')
  await wrapper.get('h2 button').trigger('click')

  expect(wrapper.findAll('li button').map((button) => button.attributes('tabindex'))).toEqual([
    undefined,
    '-1',
  ])
})
