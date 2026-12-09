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

test('offers to follow the system, or to force light or dark', () => {
  const wrapper = mountSection()

  expect(wrapper.get('h2').text()).toBe('Appearance')
  expect(wrapper.findAll('label').map((label) => label.text())).toEqual(['Match system', 'Light', 'Dark'])
})

test('checks the system choice by default', () => {
  const checked = mountSection().get<HTMLInputElement>('input:checked')

  expect(checked.element.value).toBe('system')
})

test('switches the app to the chosen theme', async () => {
  const wrapper = mountSection()

  await wrapper.get('input[value="dark"]').setValue(true)

  expect(useTheme().preference.value).toBe('dark')
  expect(document.documentElement.dataset.theme).toBe('dark')
})
