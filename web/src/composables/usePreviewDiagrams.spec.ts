import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import { resetTheme, useTheme } from './useTheme'
import { usePreviewDiagrams } from './usePreviewDiagrams'

const drawing = async (source: string, theme: string) => `<svg>${theme}:${source}</svg>`
const renderDiagram = vi.hoisted(() => vi.fn<(source: string, theme: string) => Promise<string>>())

vi.mock('@/markdown/diagrams', () => ({
  cachedDiagram: () => null,
  renderDiagram,
}))

const diagramHtml =
  '<div class="diagram"><div class="diagram-viewport"><div class="diagram-canvas">' +
  '<pre class="diagram-source">graph TD</pre></div></div></div>'

const fullscreen = ref(false)

const Host = defineComponent({
  setup() {
    const root = ref<HTMLElement | null>(null)
    usePreviewDiagrams(root, ref(diagramHtml), fullscreen)
    return () => h('div', { ref: root, innerHTML: diagramHtml })
  },
})

beforeEach(() => {
  localStorage.clear()
  renderDiagram.mockReset().mockImplementation(drawing)
  fullscreen.value = false
})
afterEach(() => resetTheme())

test('draws the diagrams with the theme shown', async () => {
  useTheme().setPreference('dark')
  const wrapper = mount(Host, { global: { plugins: [testI18n()] } })
  await flushPromises()

  expect(renderDiagram).toHaveBeenCalledWith('graph TD', 'dark')
  expect(wrapper.get('.diagram-canvas').text()).toBe('dark:graph TD')
})

test('draws the diagrams again when the theme changes', async () => {
  useTheme().setPreference('light')
  const wrapper = mount(Host, { global: { plugins: [testI18n()] } })
  await flushPromises()

  useTheme().setPreference('dark')
  await nextTick()
  await flushPromises()

  expect(renderDiagram).toHaveBeenLastCalledWith('graph TD', 'dark')
  expect(wrapper.get('.diagram-canvas').text()).toBe('dark:graph TD')
})

async function switchTheme(theme: 'light' | 'dark'): Promise<void> {
  useTheme().setPreference(theme)
  await nextTick()
  await flushPromises()
}

test('drops a drawing that finishes after the theme changed again', async () => {
  useTheme().setPreference('light')
  const wrapper = mount(Host, { global: { plugins: [testI18n()] } })
  await flushPromises()
  let finishDark: (svg: string) => void = () => undefined
  renderDiagram.mockImplementationOnce(() => new Promise((resolve) => (finishDark = resolve)))

  await switchTheme('dark')
  await switchTheme('light')
  finishDark('<svg>dark:graph TD</svg>')
  await flushPromises()

  expect(wrapper.get('.diagram-canvas').text()).toBe('light:graph TD')
})

test('waits for full screen to close before drawing the diagrams in a new theme', async () => {
  useTheme().setPreference('light')
  const wrapper = mount(Host, { global: { plugins: [testI18n()] } })
  await flushPromises()
  fullscreen.value = true
  await nextTick()

  await switchTheme('dark')
  expect(renderDiagram).not.toHaveBeenCalledWith('graph TD', 'dark')
  expect(wrapper.get('.diagram-canvas').text()).toBe('light:graph TD')

  fullscreen.value = false
  await nextTick()
  await flushPromises()
  expect(wrapper.get('.diagram-canvas').text()).toBe('dark:graph TD')
})

test('does not draw again when full screen closes without a theme change', async () => {
  useTheme().setPreference('light')
  mount(Host, { global: { plugins: [testI18n()] } })
  await flushPromises()
  const calls = renderDiagram.mock.calls.length

  fullscreen.value = true
  await nextTick()
  fullscreen.value = false
  await nextTick()
  await flushPromises()

  expect(renderDiagram.mock.calls.length).toBe(calls)
})

test('shows a diagram error once, even after a theme change', async () => {
  useTheme().setPreference('light')
  renderDiagram.mockRejectedValue(new Error('bad diagram'))
  const wrapper = mount(Host, { global: { plugins: [testI18n()] } })
  await flushPromises()

  await switchTheme('dark')

  expect(wrapper.findAll('.diagram-error')).toHaveLength(1)
})
