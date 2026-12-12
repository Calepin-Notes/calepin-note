import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, disposePinia, getActivePinia, setActivePinia } from 'pinia'
import { accountApi } from '@/api/account'
import { i18n } from '@/i18n'
import { resetTheme } from '@/composables/useTheme'
import { useAuthStore } from '@/stores/auth'
import { accountUser, signInAccount } from '@/test/account'
import LanguageField from './LanguageField.vue'

beforeEach(() => {
  localStorage.clear()
  resetTheme()
  // The stores of the previous test watch the global language: they must stop.
  const previous = getActivePinia()
  if (previous) disposePinia(previous)
  setActivePinia(createPinia())
  vi.restoreAllMocks()
  i18n.global.locale.value = 'en'
})

function mountField() {
  const pinia = getActivePinia()
  if (!pinia) throw new Error('No active Pinia')
  return mount(LanguageField, { global: { plugins: [i18n, pinia] } })
}

test('lists both languages with the current one selected', () => {
  const wrapper = mountField()

  expect(wrapper.findAll('option').map((option) => option.attributes('value'))).toEqual(['fr', 'en'])
  expect(wrapper.get('select').element.value).toBe('en')
  expect(wrapper.text()).toContain('Language')
})

test('switches the interface language at once', async () => {
  const wrapper = mountField()

  await wrapper.get('select').setValue('fr')

  expect(i18n.global.locale.value).toBe('fr')
  expect(document.documentElement.lang).toBe('fr')
})

test("records the language on the signed-in user's account", async () => {
  await signInAccount()
  const update = vi.spyOn(accountApi, 'update').mockResolvedValue({ ...accountUser, locale: 'fr' })
  const wrapper = mountField()

  await wrapper.get('select').setValue('fr')
  await flushPromises()

  expect(update).toHaveBeenCalledWith({ locale: 'fr' })
  expect(useAuthStore().user?.locale).toBe('fr')
})
