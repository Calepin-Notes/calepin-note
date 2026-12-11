import { afterEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import BaseAnchoredPopover from './BaseAnchoredPopover.vue'

const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).map((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

/** A control of the page at a known place. */
function anchorAt(rect: { top: number; left: number; width: number; height: number }): HTMLElement {
  const anchor = document.createElement('button')
  document.body.append(anchor)
  vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(rect.left, rect.top, rect.width, rect.height)
  )
  return anchor
}

function mountPopover(props: Record<string, unknown>) {
  const wrapper = mount(BaseAnchoredPopover, {
    props: { open: true, title: 'New note', counter: '1 of 8', anchor: null, ...props },
    slots: { default: 'Creates a note.', actions: '<button autofocus>Next</button>' },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  return wrapper
}

const settle = async () => {
  await nextTick()
  await nextTick()
}

test('renders its content only while open, named by its title and described by its text', async () => {
  const wrapper = mountPopover({ open: false })
  expect(wrapper.text()).toBe('')

  await wrapper.setProps({ open: true })

  const dialog = wrapper.get('dialog')
  expect(wrapper.get('h2').text()).toBe('New note')
  expect(dialog.attributes('aria-labelledby')).toBe(wrapper.get('h2').attributes('id'))
  expect(document.getElementById(dialog.attributes('aria-describedby') ?? '')?.textContent).toBe(
    'Creates a note.'
  )
  expect(wrapper.get('[data-testid="popover-counter"]').text()).toBe('1 of 8')
  expect(wrapper.get('button').text()).toBe('Next')
})

test('announces a new step: counter, title and text are one live region', () => {
  const wrapper = mountPopover({})

  const live = wrapper.get('[aria-live="polite"]')
  expect(live.attributes('aria-atomic')).toBe('true')
  expect(live.text()).toContain('1 of 8')
  expect(live.text()).toContain('New note')
  expect(live.text()).toContain('Creates a note.')
})

test('goes next to its anchor and highlights it', async () => {
  const anchor = anchorAt({ top: 100, left: 200, width: 80, height: 28 })
  const scroll = vi.fn()
  anchor.scrollIntoView = scroll

  const wrapper = mountPopover({ anchor })
  await settle()

  expect(scroll).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' })
  expect(wrapper.get('dialog').attributes('data-placement')).toBe('bottom')
  expect(wrapper.get('dialog').attributes('style')).toContain('--popover-top: 138px')
  const style = wrapper.get('[data-testid="popover-highlight"]').attributes('style')
  expect(style).toContain('--highlight-top: 96px')
  expect(style).toContain('--highlight-left: 196px')
  expect(style).toContain('--highlight-width: 88px')
  expect(style).toContain('--highlight-height: 36px')
})

test('is centered, without a highlight, when it has no anchor', async () => {
  const wrapper = mountPopover({ anchor: null })
  await settle()

  expect(wrapper.get('dialog').attributes('data-placement')).toBe('center')
  expect(wrapper.find('[data-testid="popover-highlight"]').exists()).toBe(false)
})

test('is centered when its anchor left the page', async () => {
  const anchor = anchorAt({ top: 100, left: 200, width: 80, height: 28 })
  anchor.remove()

  const wrapper = mountPopover({ anchor })
  await settle()

  expect(wrapper.get('dialog').attributes('data-placement')).toBe('center')
})

test('follows a new anchor', async () => {
  const wrapper = mountPopover({ anchor: anchorAt({ top: 100, left: 200, width: 80, height: 28 }) })
  await settle()

  await wrapper.setProps({
    anchor: anchorAt({ top: 300, left: 200, width: 80, height: 28 }),
    title: 'Search',
  })
  await settle()

  expect(wrapper.get('dialog').attributes('style')).toContain('--popover-top: 338px')
  expect(wrapper.get('h2').text()).toBe('Search')
})

test('follows its anchor when the window is resized or scrolled', async () => {
  const anchor = anchorAt({ top: 100, left: 200, width: 80, height: 28 })
  const wrapper = mountPopover({ anchor })
  await settle()

  vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(new DOMRect(200, 60, 80, 28))
  window.dispatchEvent(new Event('scroll'))
  await nextTick()

  expect(wrapper.get('dialog').attributes('style')).toContain('--popover-top: 98px')
})

test('closing it (Escape) is reported through the model', async () => {
  const wrapper = mountPopover({})

  await wrapper.get('dialog').trigger('close')

  expect(wrapper.emitted('update:open')).toEqual([[false]])
})

test('gives the focus back to the control that had it', async () => {
  const trigger = document.createElement('button')
  document.body.append(trigger)
  trigger.focus()
  const wrapper = mountPopover({ open: false })

  await wrapper.setProps({ open: true })
  await settle()
  trigger.blur()
  await wrapper.get('dialog').trigger('close')

  expect(document.activeElement).toBe(trigger)
})
