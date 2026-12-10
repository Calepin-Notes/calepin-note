import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import PastelTile from './PastelTile.vue'

test('uses the pastel background and size', () => {
  const wrapper = mount(PastelTile, { props: { color: 'lavender', size: 'sm' } })
  expect(wrapper.classes()).toEqual(expect.arrayContaining(['bg-lavender', 'size-4', 'rounded-tile']))
  expect(wrapper.attributes('aria-hidden')).toBe('true')
})

test('renders a small round dot', () => {
  const wrapper = mount(PastelTile, { props: { color: 'rose', size: 'dot' } })
  expect(wrapper.classes()).toEqual(expect.arrayContaining(['bg-rose', 'size-2.5', 'rounded-pill']))
})

test('falls back to mint for an unknown color', () => {
  expect(mount(PastelTile, { props: { color: null } }).classes()).toContain('bg-mint')
})
