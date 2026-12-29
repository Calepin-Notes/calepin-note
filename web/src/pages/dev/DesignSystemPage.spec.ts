import { afterEach, beforeEach, expect, test } from 'vitest'
import { createPinia } from 'pinia'
import { shallowMount } from '@vue/test-utils'
import { codeTokens, statusTokens } from '@calepin/shared/brand'
import { testI18n } from '@/test/i18n'
import { resetTheme } from '@/composables/useTheme'
import en from '@/locales/en/design.json'
import DesignSystemPage from './DesignSystemPage.vue'

beforeEach(() => localStorage.clear())
afterEach(() => resetTheme())

test('says what each status means', () => {
  const wrapper = shallowMount(DesignSystemPage, { global: { plugins: [testI18n(), createPinia()] } })

  expect(wrapper.text()).toContain(en.design.statuses)
  expect(wrapper.text()).toContain('Failure, invalid, destructive')
  for (const status of statusTokens) {
    expect(wrapper.text()).not.toContain(`design.statusRoles.${status}`)
  }
})

test('shows an alert of each kind, with its name', () => {
  const wrapper = shallowMount(DesignSystemPage, { global: { plugins: [testI18n(), createPinia()] } })

  const titles = wrapper.findAll('.markdown-alert-title').map((title) => title.text())
  expect(titles).toEqual(['Note', 'Tip', 'Important', 'Warning', 'Caution'])
})

test('shows the colors of the code blocks, role by role', () => {
  const wrapper = shallowMount(DesignSystemPage, { global: { plugins: [testI18n()] } })

  const samples = wrapper.findAll('[data-testid="design-code-colors"] [class^="syntax-"]')
  expect(samples.map((sample) => sample.classes()[0])).toEqual(
    [...codeTokens, 'deleted', 'inserted'].map((role) => `syntax-${role}`)
  )
})
