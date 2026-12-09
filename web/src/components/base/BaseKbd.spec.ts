import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseKbd from './BaseKbd.vue'

test('shows one key cap per chord of a binding', () => {
  const wrapper = mount(BaseKbd, { props: { binding: 'mod+k mod+s' } })
  const caps = wrapper.findAll('kbd').map((cap) => cap.text())
  expect(caps).toHaveLength(2)
  expect(caps.every((cap) => cap.endsWith('K') || cap.endsWith('S'))).toBe(true)
})

test('shows a single key without modifiers as is', () => {
  const wrapper = mount(BaseKbd, { props: { binding: '?' } })
  expect(wrapper.get('kbd').text()).toBe('?')
})
