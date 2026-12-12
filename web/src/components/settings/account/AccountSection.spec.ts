import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { resetTheme } from '@/composables/useTheme'
import { mountWithStores } from '@/test/components'
import { signInAccount } from '@/test/account'
import AccountSection from './AccountSection.vue'

beforeEach(async () => {
  localStorage.clear()
  resetTheme()
  setActivePinia(createPinia())
  vi.restoreAllMocks()
  await signInAccount()
})

test('offers the language, the e-mail address and the password', () => {
  const wrapper = mountWithStores(AccountSection)

  expect(wrapper.get('h2').text()).toBe('Account')
  expect(wrapper.find('[data-testid="account-language"]').exists()).toBe(true)
  expect(wrapper.find('[data-testid="email-change-form"]').exists()).toBe(true)
  expect(wrapper.find('[data-testid="password-change-form"]').exists()).toBe(true)
})

test('keeps only the language offline, and the rest once the network is back', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const wrapper = mountWithStores(AccountSection)

  expect(wrapper.find('[data-testid="account-language"]').exists()).toBe(true)
  expect(wrapper.find('[data-testid="email-change-form"]').exists()).toBe(false)
  expect(wrapper.text()).toContain('Connect to the internet')

  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  window.dispatchEvent(new Event('online'))
  await flushPromises()

  expect(wrapper.find('[data-testid="password-change-form"]').exists()).toBe(true)
})
