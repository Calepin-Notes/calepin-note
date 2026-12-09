import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import { resetTheme, useTheme } from './useTheme'
import { usePreviewDiagrams } from './usePreviewDiagrams'

const renderDiagram = vi.hoisted(() =>
  vi.fn(async (source: string, theme: string) => `<svg>${theme}:${source}</svg>`)
)

vi.mock('@/markdown/diagrams', () => ({
  cachedDiagram: () => null,
  renderDiagram,
}))

const diagramHtml =
  '<div class="diagram"><div class="diagram-viewport"><div class="diagram-canvas">' +
  '<pre class="diagram-source">graph TD</pre></div></div></div>'

const Host = defineComponent({
  setup() {
    const root = ref<HTMLElement | null>(null)
    usePreviewDiagrams(root, ref(diagramHtml), ref(false))
    return () => h('div', { ref: root, innerHTML: diagramHtml })
  },
})

beforeEach(() => {
  localStorage.clear()
  renderDiagram.mockClear()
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
