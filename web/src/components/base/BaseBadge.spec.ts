import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { Check } from 'lucide-vue-next'
import BaseBadge from './BaseBadge.vue'

test('shows its words on a neutral background, without an icon by default', () => {
  const wrapper = mount(BaseBadge, { slots: { default: 'Shared' } })

  expect(wrapper.text()).toBe('Shared')
  expect(wrapper.classes()).toContain('bg-surface-muted')
  expect(wrapper.find('svg').exists()).toBe(false)
})

test('takes a tone and an icon hidden from screen readers', () => {
  const wrapper = mount(BaseBadge, { props: { tone: 'success', icon: Check }, slots: { default: 'Added' } })

  expect(wrapper.classes()).toContain('bg-success-tint')
  expect(wrapper.get('svg').attributes('aria-hidden')).toBe('true')
})

test('leaves the background to the caller when plain', () => {
  const wrapper = mount(BaseBadge, { props: { tone: 'plain' }, attrs: { class: 'bg-pastel-mint' } })

  expect(wrapper.classes().filter((name) => name.startsWith('bg-'))).toEqual(['bg-pastel-mint'])
})
