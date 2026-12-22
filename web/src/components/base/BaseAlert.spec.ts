import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseAlert from './BaseAlert.vue'

test('announces information politely and errors assertively', () => {
  expect(mount(BaseAlert, { slots: { default: 'Hi' } }).attributes('role')).toBe('status')
  expect(mount(BaseAlert, { props: { tone: 'error' } }).attributes('role')).toBe('alert')
})

test('a dense alert drops its vertical padding', () => {
  const dense = mount(BaseAlert, { props: { dense: true }, slots: { default: 'Hello' } })
  const normal = mount(BaseAlert, { slots: { default: 'Hello' } })

  expect(dense.classes()).not.toContain('py-2')
  expect(normal.classes()).toContain('py-2')
})
