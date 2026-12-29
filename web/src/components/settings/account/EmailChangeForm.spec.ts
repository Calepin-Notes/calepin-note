import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { accountApi } from '@/api/account'
import { ApiError } from '@/api/errors'
import { resetTheme } from '@/composables/useTheme'
import { useAuthStore } from '@/stores/auth'
import { mountWithStores } from '@/test/components'
import { accountUser, signInAccount } from '@/test/account'
import EmailChangeForm from './EmailChangeForm.vue'

beforeEach(async () => {
  localStorage.clear()
  resetTheme()
  setActivePinia(createPinia())
  vi.restoreAllMocks()
  await signInAccount()
})

async function fill(wrapper: ReturnType<typeof mountWithStores>, email: string, password: string) {
  await wrapper.get('input[type="email"]').setValue(email)
  await wrapper.get('input[type="password"]').setValue(password)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

test('shows the current address', () => {
  const wrapper = mountWithStores(EmailChangeForm)

  expect(wrapper.text()).toContain('Current address: alice@example.test')
})

test('asks for the change and tells where the link went, the address unchanged', async () => {
  const update = vi.spyOn(accountApi, 'update').mockResolvedValue(accountUser)
  const wrapper = mountWithStores(EmailChangeForm)

  await fill(wrapper, ' new@example.test ', 'my-password')

  expect(update).toHaveBeenCalledWith({ email: 'new@example.test', currentPassword: 'my-password' })
  expect(wrapper.text()).toContain('A confirmation link was sent to new@example.test.')
  expect(useAuthStore().user?.email).toBe('alice@example.test')
})

test('says when the address is used by another account', async () => {
  vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(409, 'E_EMAIL_TAKEN'))
  const wrapper = mountWithStores(EmailChangeForm)

  await fill(wrapper, 'taken@example.test', 'my-password')

  expect(wrapper.text()).toContain('An account already exists with this email.')
  expect(wrapper.text()).not.toContain('A confirmation link was sent')
  expect(document.activeElement).toBe(wrapper.get('input[type="email"]').element)
})

test('shows an invalid address next to its field', async () => {
  vi.spyOn(accountApi, 'update').mockRejectedValue(
    new ApiError(422, 'E_VALIDATION_ERROR', { email: { rule: 'email', message: 'x' } })
  )
  const wrapper = mountWithStores(EmailChangeForm)

  await fill(wrapper, 'not-an-address', 'my-password')

  expect(wrapper.text()).toContain('Enter a valid email address.')
})

test('asks for the password again when it is wrong', async () => {
  vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(400, 'E_WRONG_PASSWORD'))
  const wrapper = mountWithStores(EmailChangeForm)

  await fill(wrapper, 'new@example.test', 'not-my-password')

  expect(document.activeElement).toBe(wrapper.get('input[type="password"]').element)
})
