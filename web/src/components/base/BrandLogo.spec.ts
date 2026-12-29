import { afterEach, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { brand } from '@calepin/shared/brand'
import { resetTheme, useTheme } from '@/composables/useTheme'
import logoInverseUrl from '@/assets/brand/calepin-notes-logo-inverse.svg'
import symbolInverseUrl from '@/assets/brand/calepin-notes-symbole-inverse.svg'
import BrandLogo from './BrandLogo.vue'

afterEach(() => {
  resetTheme()
  localStorage.clear()
})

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

test('shows the inverse logo and symbol on an optional dark theme', async () => {
  const lightLogo = mount(BrandLogo).get('img').attributes('src')
  const lightSymbol = mount(BrandLogo, { props: { compact: true } })
    .get('img')
    .attributes('src')
  useTheme().setFamily('nord')
  useTheme().setPreference('dark')
  await nextTick()

  const darkLogo = mount(BrandLogo).get('img').attributes('src')
  const darkSymbol = mount(BrandLogo, { props: { compact: true } })
    .get('img')
    .attributes('src')

  expect(darkLogo).toBe(logoInverseUrl)
  expect(darkSymbol).toBe(symbolInverseUrl)
  expect(lightLogo).not.toBe(logoInverseUrl)
  expect(lightSymbol).not.toBe(symbolInverseUrl)
})

test('stands on its tile in dark Calepin only, in the standard version', async () => {
  const wrapper = mount(BrandLogo)
  const tile = () => wrapper.find('[data-testid="logo-tile"]').exists()
  const lightLogo = wrapper.get('img').attributes('src')
  expect(tile()).toBe(false)

  useTheme().setPreference('dark')
  await nextTick()
  expect(tile()).toBe(true)
  expect(wrapper.get('img').attributes('src')).toBe(lightLogo)

  useTheme().setFamily('nord')
  await nextTick()
  expect(tile()).toBe(false)
  expect(wrapper.get('img').attributes('src')).toBe(logoInverseUrl)
})

test('is smaller in the sidebar, with the same file', () => {
  const full = mount(BrandLogo).get('img')
  const small = mount(BrandLogo, { props: { small: true } }).get('img')

  expect(small.attributes('src')).toBe(full.attributes('src'))
  expect(small.classes()).toContain('h-8')
})
