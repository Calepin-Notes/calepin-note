import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseIconButton from './BaseIconButton.vue'

test('exposes its label and pressed state', () => {
  const wrapper = mount(BaseIconButton, {
    props: { label: 'Pin', pressed: true },
    slots: { default: '<svg />' },
  })
  const button = wrapper.get('button')
  expect(button.attributes('aria-label')).toBe('Pin')
  expect(button.attributes('title')).toBe('Pin')
  expect(button.attributes('aria-pressed')).toBe('true')
})

test('omits aria-pressed when not a toggle', () => {
  const wrapper = mount(BaseIconButton, { props: { label: 'Add' } })
  expect(wrapper.get('button').attributes('aria-pressed')).toBeUndefined()
})

test('an unpressed toggle says so to assistive technologies', () => {
  const wrapper = mount(BaseIconButton, { props: { label: 'Pin', pressed: false } })
  expect(wrapper.get('button').attributes('aria-pressed')).toBe('false')
})
