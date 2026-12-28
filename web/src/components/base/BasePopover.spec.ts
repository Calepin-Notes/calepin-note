import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BasePopover from './BasePopover.vue'

function mountPopover() {
  return mount(BasePopover, {
    props: { label: 'Options' },
    slots: { default: '<p>Panel</p>', icon: '<span>i</span>' },
    attachTo: document.body,
  })
}

test('opens and closes its panel', async () => {
  const wrapper = mountPopover()
  expect(wrapper.find('[role="dialog"]').exists()).toBe(false)

  await wrapper.get('button').trigger('click')
  expect(wrapper.get('[role="dialog"]').text()).toBe('Panel')
  expect(wrapper.get('button').attributes('aria-expanded')).toBe('true')

  await wrapper.get('button').trigger('click')
  expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  wrapper.unmount()
})

test('closes on Escape and on a click outside', async () => {
  const wrapper = mountPopover()
  await wrapper.get('button').trigger('click')
  await wrapper.trigger('keydown', { key: 'Escape' })
  expect(wrapper.find('[role="dialog"]').exists()).toBe(false)

  await wrapper.get('button').trigger('click')
  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
  await wrapper.vm.$nextTick()
  expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  wrapper.unmount()
})

test('moves the focus into the panel and back to the button on Escape', async () => {
  const wrapper = mount(BasePopover, {
    props: { label: 'Options' },
    slots: { default: '<input aria-label="Field">', icon: '<span>i</span>' },
    attachTo: document.body,
  })
  await wrapper.get('button').trigger('click')
  await wrapper.vm.$nextTick()
  expect(document.activeElement).toBe(wrapper.get('input').element)

  await wrapper.get('input').trigger('keydown', { key: 'Escape' })

  expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  expect(document.activeElement).toBe(wrapper.get('button').element)
  wrapper.unmount()
})

test('aligned on its container, the panel is not positioned by the button', async () => {
  const wrapper = mount(BasePopover, { props: { label: 'Options', anchor: 'container' } })

  await wrapper.get('button').trigger('click')

  expect(wrapper.classes()).not.toContain('relative')
  expect(wrapper.get('[role="dialog"]').classes()).toContain('right-2')
})

test('aligns its panel on the side asked for', async () => {
  const wrapper = mount(BasePopover, { props: { label: 'Options', align: 'left' } })

  await wrapper.get('button').trigger('click')

  expect(wrapper.get('[role="dialog"]').classes()).toContain('left-0')
})
