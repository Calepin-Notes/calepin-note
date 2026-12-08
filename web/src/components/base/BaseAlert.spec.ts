import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseAlert from './BaseAlert.vue'

test('announces information politely and errors assertively', () => {
  expect(mount(BaseAlert, { slots: { default: 'Hi' } }).attributes('role')).toBe('status')
  expect(mount(BaseAlert, { props: { tone: 'error' } }).attributes('role')).toBe('alert')
})
