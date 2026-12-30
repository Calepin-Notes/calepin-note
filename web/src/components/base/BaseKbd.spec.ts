import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import BaseKbd from './BaseKbd.vue'

function mountKbd(binding: string) {
  return mount(BaseKbd, { props: { binding }, global: { plugins: [testI18n()] } })
}

test('shows one key cap per chord of a binding', () => {
  const caps = mountKbd('mod+k mod+s')
    .findAll('kbd')
    .map((cap) => cap.text())
  expect(caps).toHaveLength(2)
  expect(caps.every((cap) => cap.endsWith('K') || cap.endsWith('S'))).toBe(true)
})

test('shows a single key without modifiers as is', () => {
  expect(mountKbd('?').get('kbd').text()).toBe('?')
})

test('gives screen readers the names of the keys, not the symbols', () => {
  const wrapper = mountKbd('mod+shift+arrowup')

  expect(wrapper.get('kbd').attributes('aria-hidden')).toBe('true')
  expect(wrapper.get('.sr-only').text()).toBe('Control Shift Up arrow')
})
