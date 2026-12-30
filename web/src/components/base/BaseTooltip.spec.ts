import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { TOOLTIP_DELAY } from '@/composables/useTooltip'
import { testI18n } from '@/test/i18n'
import BaseIconButton from './BaseIconButton.vue'
import BaseMenu from './BaseMenu.vue'
import BasePopover from './BasePopover.vue'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.useRealTimers()
})

/** happy-dom lays nothing out: the control is given a place in the window. */
function placeAt(element: Element, left: number, top: number): void {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(left, top, 28, 28))
}

async function hover(wrapper: ReturnType<typeof mount>): Promise<void> {
  await wrapper.vm.$nextTick()
  placeAt(wrapper.get('button').element, 100, 20)
  await wrapper.get('button').trigger('pointerenter')
  await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY)
}

test('names an icon button with its keys, under it', async () => {
  const wrapper = mount(BaseIconButton, {
    props: { label: 'Preview only', binding: 'mod+e' },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
  expect(wrapper.find('[data-testid="tooltip"]').exists()).toBe(false)

  await hover(wrapper)

  const tooltip = wrapper.get('[data-testid="tooltip"]')
  expect(tooltip.text()).toContain('Preview only')
  expect(tooltip.get('kbd').text()).toBe('Ctrl+E')
  expect(tooltip.attributes('style')).toContain('top: 54px')
  wrapper.unmount()
})

test('repeats nothing to assistive technologies, which get the name and the keys', async () => {
  const wrapper = mount(BaseIconButton, {
    props: { label: 'Preview only', binding: 'mod+e' },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })

  await hover(wrapper)

  const button = wrapper.get('button')
  expect(button.attributes('aria-label')).toBe('Preview only')
  expect(button.attributes('aria-keyshortcuts')).toBe('Control+E')
  expect(button.attributes('title')).toBeUndefined()
  expect(wrapper.get('[data-testid="tooltip"]').attributes('aria-hidden')).toBe('true')
  wrapper.unmount()
})

test('shows no key cap for a control without a shortcut', async () => {
  const wrapper = mount(BaseIconButton, { props: { label: 'Pin' }, attachTo: document.body })

  await hover(wrapper)

  expect(wrapper.get('[data-testid="tooltip"]').text()).toBe('Pin')
  expect(wrapper.find('kbd').exists()).toBe(false)
  wrapper.unmount()
})

test('goes away with a control scrolled out of the window', async () => {
  const wrapper = mount(BaseIconButton, { props: { label: 'Pin' }, attachTo: document.body })
  await hover(wrapper)

  placeAt(wrapper.get('button').element, 100, -200)
  window.dispatchEvent(new Event('scroll'))
  await wrapper.vm.$nextTick()

  expect(wrapper.find('[data-testid="tooltip"]').exists()).toBe(false)
  wrapper.unmount()
})

test.each([
  ['menu', BaseMenu, { label: 'Actions', items: [{ key: 'a', label: 'First' }] }],
  ['popover', BasePopover, { label: 'Outline' }],
])('the trigger of a %s has one, not while it is open', async (_, component, props) => {
  const wrapper = mount(component as typeof BaseMenu, { props: props as never, attachTo: document.body })
  await hover(wrapper)
  expect(wrapper.get('[data-testid="tooltip"]').text()).toBe(props.label)

  await wrapper.get('button').trigger('click')
  await hover(wrapper)

  expect(wrapper.find('[data-testid="tooltip"]').exists()).toBe(false)
  wrapper.unmount()
})

test('a menu whose button shows text has none', async () => {
  const wrapper = mount(BaseMenu, {
    props: { label: 'Sort', variant: 'text', items: [{ key: 'a', label: 'First' }] },
    attachTo: document.body,
  })

  await hover(wrapper)

  expect(wrapper.find('[data-testid="tooltip"]').exists()).toBe(false)
  wrapper.unmount()
})
