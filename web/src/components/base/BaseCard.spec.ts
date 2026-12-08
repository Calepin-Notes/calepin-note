import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseCard from './BaseCard.vue'

test('uses the outline border, coral when selected', () => {
  expect(mount(BaseCard).classes()).toContain('border-outline')
  expect(mount(BaseCard, { props: { selected: true } }).classes()).toContain('border-coral')
})
