import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { accountApi } from '@/api/account'
import { ApiError } from '@/api/errors'
import { resetTheme } from '@/composables/useTheme'
import { mountWithStores } from '@/test/components'
import { accountUser, signInAccount } from '@/test/account'
import PasswordChangeForm from './PasswordChangeForm.vue'

beforeEach(async () => {
  localStorage.clear()
  resetTheme()
  setActivePinia(createPinia())
  vi.restoreAllMocks()
  await signInAccount()
})

const currentField = (wrapper: ReturnType<typeof mountWithStores>) =>
  wrapper.get<HTMLInputElement>('input[autocomplete="current-password"]')
const newField = (wrapper: ReturnType<typeof mountWithStores>) =>
  wrapper.get<HTMLInputElement>('input[autocomplete="new-password"]')

async function fill(wrapper: ReturnType<typeof mountWithStores>, current: string, next: string) {
  await currentField(wrapper).setValue(current)
  await newField(wrapper).setValue(next)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

test('cannot be sent until both passwords are typed', () => {
  const wrapper = mountWithStores(PasswordChangeForm)

  expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
})

test('changes the password with the current one and says the other sessions are out', async () => {
  const update = vi.spyOn(accountApi, 'update').mockResolvedValue(accountUser)
  const wrapper = mountWithStores(PasswordChangeForm)

  await fill(wrapper, 'my-old-password', 'my-new-password')

  expect(update).toHaveBeenCalledWith({ currentPassword: 'my-old-password', password: 'my-new-password' })
  expect(wrapper.text()).toContain('Your other sessions were signed out')
  expect(wrapper.findAll('input').map((input) => input.element.value)).toEqual(['', ''])
})

test('says when the current password is wrong, and forgets it', async () => {
  vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(400, 'E_WRONG_PASSWORD'))
  const wrapper = mountWithStores(PasswordChangeForm)

  await fill(wrapper, 'not-my-password', 'my-new-password')

  expect(wrapper.text()).toContain('Your current password is incorrect.')
  expect(currentField(wrapper).element.value).toBe('')
  expect(newField(wrapper).element.value).toBe('my-new-password')
  expect(document.activeElement).toBe(currentField(wrapper).element)
})

test('shows the rule a too short new password breaks', async () => {
  vi.spyOn(accountApi, 'update').mockRejectedValue(
    new ApiError(422, 'E_VALIDATION_ERROR', { password: { rule: 'minLength', message: 'x' } })
  )
  const wrapper = mountWithStores(PasswordChangeForm)

  await fill(wrapper, 'my-old-password', 'short')

  expect(wrapper.text()).toContain('Must be at least 10 characters.')
  expect(document.activeElement).toBe(newField(wrapper).element)
})
