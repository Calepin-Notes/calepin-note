import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import { resetTheme, useTheme } from './useTheme'
import { DiagramPartMissingError } from '@/markdown/diagrams'
import { usePreviewDiagrams } from './usePreviewDiagrams'

const drawing = async (source: string, theme: string) => `<svg>${theme}:${source}</svg>`
const renderDiagram = vi.hoisted(() => vi.fn<(source: string, theme: string) => Promise<string>>())

vi.mock('@/markdown/diagrams', () => ({
  cachedDiagram: () => null,
  DiagramPartMissingError: class extends Error {},
  renderDiagram,
}))

const diagramHtml =
  '<div class="diagram"><button class="zoom">+</button>' +
  '<div class="diagram-viewport" tabindex="0"><div class="diagram-canvas">' +
  '<pre class="diagram-source">graph TD</pre></div></div></div>'

const fullscreen = ref(false)

const Host = defineComponent({
  setup() {
    const root = ref<HTMLElement | null>(null)
    const { onKeydown, onPointerDown } = usePreviewDiagrams(root, ref(diagramHtml), fullscreen)
    return () => h('div', { ref: root, innerHTML: diagramHtml, onKeydown, onPointerdown: onPointerDown })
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

test('says how to get a layout missing on the device, the source still shown', async () => {
  renderDiagram.mockRejectedValue(new DiagramPartMissingError())
  const wrapper = mount(Host, { global: { plugins: [testI18n()] } })
  await flushPromises()

  expect(wrapper.get('.diagram-error').text()).toContain('Connect to the internet')
  expect(wrapper.get('.diagram-source').text()).toBe('graph TD')
})

async function mountDiagram() {
  const wrapper = mount(Host, { global: { plugins: [testI18n()] }, attachTo: document.body })
  await flushPromises()
  const viewport = wrapper.get<HTMLElement>('.diagram-viewport')
  const transform = () => wrapper.get<HTMLElement>('.diagram-canvas').element.style.transform
  return { wrapper, viewport, transform }
}

test('moves and zooms a focused diagram from the keyboard, away from the keys around it', async () => {
  const { wrapper, viewport, transform } = await mountDiagram()
  const outside = vi.fn()
  window.addEventListener('keydown', outside)
  viewport.element.focus()

  await viewport.trigger('keydown', { key: 'ArrowRight' })
  await viewport.trigger('keydown', { key: '+' })
  expect(transform()).toBe('translate(-40px, 0px) scale(1.25)')
  expect(outside).not.toHaveBeenCalled()
  await viewport.trigger('keydown', { key: '0' })

  expect(transform()).toBe('translate(0px, 0px) scale(1)')
  window.removeEventListener('keydown', outside)
  wrapper.unmount()
})

test('leaves the keys to the page once a diagram is only clicked, until it is reached again', async () => {
  const { wrapper, viewport, transform } = await mountDiagram()

  await viewport.trigger('pointerdown', { button: 0 })
  viewport.element.focus()
  await viewport.trigger('keydown', { key: 'ArrowRight' })
  expect(transform()).toBe('')

  viewport.element.blur()
  viewport.element.focus()
  await viewport.trigger('keydown', { key: 'ArrowRight' })
  expect(transform()).toBe('translate(-40px, 0px) scale(1)')
  wrapper.unmount()
})

test('takes the arrows from the buttons of a diagram in full screen only', async () => {
  const { wrapper, transform } = await mountDiagram()
  const button = wrapper.get('.zoom')

  await button.trigger('keydown', { key: 'ArrowDown' })
  expect(transform()).toBe('')
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    value: wrapper.get('.diagram').element,
  })
  await button.trigger('keydown', { key: 'ArrowDown' })

  expect(transform()).toBe('translate(0px, -40px) scale(1)')
  Reflect.deleteProperty(document, 'fullscreenElement')
  wrapper.unmount()
})
