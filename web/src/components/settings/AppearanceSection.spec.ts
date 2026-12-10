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

test('offers the color themes, then to follow the system or to force light or dark', () => {
  const wrapper = mountSection()

  expect(wrapper.get('h2').text()).toBe('Appearance')
  expect(wrapper.findAll('label').map((label) => label.text())).toEqual([
    'Calepin (cream and coral)',
    'Graphite (gray and blue)',
    'Match system',
    'Light',
    'Dark',
  ])
})

test('checks Calepin and the system choice by default', () => {
  const checked = mountSection().findAll<HTMLInputElement>('input:checked')

  expect(checked.map((input) => input.element.value)).toEqual(['calepin', 'system'])
})

test('switches the app to the Graphite color theme', async () => {
  const wrapper = mountSection()

  await wrapper.get('input[value="graphite"]').setValue(true)

  expect(useTheme().family.value).toBe('graphite')
  expect(document.documentElement.dataset.theme).toBe('graphite-light')
})

test('switches the app to the chosen theme', async () => {
  const wrapper = mountSection()

  await wrapper.get('input[value="dark"]').setValue(true)

  expect(useTheme().preference.value).toBe('dark')
  expect(document.documentElement.dataset.theme).toBe('dark')
})
