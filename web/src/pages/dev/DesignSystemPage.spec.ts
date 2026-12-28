import { afterEach, beforeEach, expect, test } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { statusTokens } from '@calepin/shared/brand'
import { testI18n } from '@/test/i18n'
import { resetTheme } from '@/composables/useTheme'
import en from '@/locales/en/design.json'
import DesignSystemPage from './DesignSystemPage.vue'

beforeEach(() => localStorage.clear())
afterEach(() => resetTheme())

test('says what each status means', () => {
  const wrapper = shallowMount(DesignSystemPage, { global: { plugins: [testI18n()] } })

  expect(wrapper.text()).toContain(en.design.statuses)
  expect(wrapper.text()).toContain('Failure, invalid, destructive')
  for (const status of statusTokens) {
    expect(wrapper.text()).not.toContain(`design.statusRoles.${status}`)
  }
})
