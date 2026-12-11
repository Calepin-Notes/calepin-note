import { afterEach, beforeEach, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import { resetTheme, useTheme } from '@/composables/useTheme'
import AppearanceSection from './AppearanceSection.vue'

beforeEach(() => localStorage.clear())
afterEach(() => resetTheme())

function mountSection() {
  return mount(AppearanceSection, { global: { plugins: [testI18n()] } })
}

test('says what follows the account and what stays on the device', () => {
  const wrapper = mountSection()

  expect(wrapper.get('h2').text()).toBe('Appearance')
  expect(wrapper.text()).toContain('The color theme follows your account on all your devices.')
  expect(wrapper.text()).toContain('Light or dark is kept on this device.')
})

test('offers the theme picker with Calepin and the system choice by default', () => {
  const wrapper = mountSection()

  expect(wrapper.find('[data-testid="theme-picker"]').exists()).toBe(true)
  const checked = wrapper.findAll<HTMLInputElement>('input:checked')
  expect(checked.map((input) => input.element.value)).toEqual(['calepin', 'system'])
})

test('switches the app to the color theme picked', async () => {
  const wrapper = mountSection()

  await wrapper.get('input[value="graphite"]').setValue(true)

  expect(useTheme().family.value).toBe('graphite')
  expect(document.documentElement.dataset.theme).toBe('graphite-light')
})

test('switches the app to the appearance picked', async () => {
  const wrapper = mountSection()

  await wrapper.get('input[value="dark"]').setValue(true)

  expect(useTheme().preference.value).toBe('dark')
  expect(document.documentElement.dataset.theme).toBe('dark')
})
