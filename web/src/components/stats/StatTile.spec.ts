import { expect, test } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import StatTile from './StatTile.vue'

test('shows the value, then what it counts, as a list item', () => {
  const wrapper = mount(StatTile, { props: { label: 'Notes created', value: '12', color: 'mint' } })

  expect(wrapper.element.tagName).toBe('LI')
  expect(wrapper.get('[data-testid="stat-value"]').text()).toBe('12')
  expect(wrapper.text()).toBe('12Notes created')
})

test('holds its icon in a pastel tile hidden from screen readers', () => {
  const wrapper = mount(StatTile, {
    props: { label: 'Current streak', value: '3 days', color: 'sun' },
    slots: { default: () => h('svg', { 'data-testid': 'icon' }) },
  })

  const tile = wrapper.get('[data-testid="pastel-tile"]')
  expect(tile.classes()).toContain('bg-sun')
  expect(tile.attributes('aria-hidden')).toBe('true')
  expect(tile.find('[data-testid="icon"]').exists()).toBe(true)
})

test('an unknown colour falls back to mint', () => {
  const wrapper = mount(StatTile, { props: { label: 'x', value: '0', color: 'nope' } })

  expect(wrapper.get('[data-testid="pastel-tile"]').classes()).toContain('bg-mint')
})
