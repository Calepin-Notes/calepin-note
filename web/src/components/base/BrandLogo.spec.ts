import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { brand } from '@calepin/shared/brand'
import BrandLogo from './BrandLogo.vue'

test('uses the brand name as alternative text', () => {
  expect(mount(BrandLogo).get('img').attributes('alt')).toBe(brand.name)
})

test('switches to the symbol when compact', () => {
  const full = mount(BrandLogo).get('img').attributes('src')
  const compact = mount(BrandLogo, { props: { compact: true } })
    .get('img')
    .attributes('src')
  expect(compact).not.toBe(full)
})
