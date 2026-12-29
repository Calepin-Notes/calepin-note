import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseCard from './BaseCard.vue'

test('uses the line border, ink when selected', () => {
  expect(mount(BaseCard).classes()).toContain('border-line')
  expect(mount(BaseCard, { props: { selected: true } }).classes()).toContain('border-ink')
})
