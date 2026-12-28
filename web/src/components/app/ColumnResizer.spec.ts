import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import ColumnResizer from './ColumnResizer.vue'

const props = { label: 'Resize sidebar', width: 256, min: 192, max: 400 }

function pointer(type: string, clientX: number): PointerEvent {
  // jsdom has no PointerEvent constructor: a MouseEvent carries clientX.
  return new MouseEvent(type, { clientX, bubbles: true }) as PointerEvent
}

test('is an accessible separator', () => {
  const separator = mount(ColumnResizer, { props }).get('[role="separator"]')
  expect(separator.attributes('aria-label')).toBe('Resize sidebar')
  expect(separator.attributes('aria-valuenow')).toBe('256')
})

test('shows a grip that screen readers skip, and says what it does on hover', () => {
  const wrapper = mount(ColumnResizer, { props })

  expect(wrapper.get('[data-testid="column-grip"]').attributes('aria-hidden')).toBe('true')
  expect(wrapper.attributes('title')).toBe('Resize sidebar')
})

test('resizes with the arrow keys', async () => {
  const wrapper = mount(ColumnResizer, { props })

  await wrapper.trigger('keydown', { key: 'ArrowRight' })
  await wrapper.trigger('keydown', { key: 'ArrowLeft' })

  expect(wrapper.emitted('resize')).toEqual([[272], [240]])
})

test('Home and End jump to the minimum and maximum widths', async () => {
  const wrapper = mount(ColumnResizer, { props })

  await wrapper.trigger('keydown', { key: 'Home' })
  await wrapper.trigger('keydown', { key: 'End' })

  expect(wrapper.emitted('resize')).toEqual([[192], [400]])
})

test('emits nothing when a key would not change the width', async () => {
  const wrapper = mount(ColumnResizer, { props: { ...props, width: 400 } })

  await wrapper.trigger('keydown', { key: 'ArrowRight' })
  await wrapper.trigger('keydown', { key: 'End' })

  expect(wrapper.emitted('resize')).toBeUndefined()
})

test('follows the pointer within the bounds, without repeating a width', async () => {
  const wrapper = mount(ColumnResizer, { props })
  const handle = wrapper.element as HTMLElement

  await wrapper.trigger('pointerdown', { clientX: 100 })
  handle.dispatchEvent(pointer('pointermove', 120))
  handle.dispatchEvent(pointer('pointermove', 500))
  handle.dispatchEvent(pointer('pointermove', 600))

  expect(wrapper.emitted('resize')).toEqual([[276], [400]])
})

test('stops following the pointer once released', async () => {
  const wrapper = mount(ColumnResizer, { props })
  const handle = wrapper.element as HTMLElement

  await wrapper.trigger('pointerdown', { clientX: 100 })
  handle.dispatchEvent(pointer('pointerup', 100))
  handle.dispatchEvent(pointer('pointermove', 150))

  expect(wrapper.emitted('resize')).toBeUndefined()
})

test('stops following the pointer when the browser cancels it', async () => {
  const wrapper = mount(ColumnResizer, { props })
  const handle = wrapper.element as HTMLElement

  await wrapper.trigger('pointerdown', { clientX: 100 })
  handle.dispatchEvent(pointer('pointercancel', 100))
  handle.dispatchEvent(pointer('pointermove', 150))

  expect(wrapper.emitted('resize')).toBeUndefined()
})
