import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { useAuthStore } from '@/stores/auth'
import { buttonByText, mountWithStores } from '@/test/components'
import { expectAskedAgain } from '@/test/focus'
import TwoFactorStep from './TwoFactorStep.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  vi.restoreAllMocks()
})

function mountStep() {
  const complete = vi.spyOn(useAuthStore(), 'completeTwoFactor')
  const wrapper = mountWithStores(TwoFactorStep, { email: 'a@b.test' })
  return { wrapper, complete }
}

test('puts the focus in the code field', () => {
  const { wrapper } = mountStep()

  expect(document.activeElement).toBe(wrapper.get('input').element)
})

test('sends the code without its spaces and reports the sign-in done', async () => {
  const { wrapper, complete } = mountStep()
  complete.mockResolvedValue('signed-in')

  await wrapper.get('input').setValue('123 456')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(complete).toHaveBeenCalledExactlyOnceWith('a@b.test', { code: '123456' })
  expect(wrapper.emitted('done')).toHaveLength(1)
})

test('reports a deleted account instead of a sign-in', async () => {
  const { wrapper, complete } = mountStep()
  complete.mockResolvedValue('pending-deletion')

  await wrapper.get('input').setValue('123456')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.emitted('pendingDeletion')).toHaveLength(1)
  expect(wrapper.emitted('done')).toBeUndefined()
})

test('sends a recovery code in its canonical form', async () => {
  const { wrapper, complete } = mountStep()
  complete.mockResolvedValue('signed-in')

  await buttonByText(wrapper, 'Use a recovery code').trigger('click')
  await wrapper.get('input').setValue('k7qmx4tprd')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.text()).toContain('Enter one of your recovery codes')
  expect(complete).toHaveBeenCalledExactlyOnceWith('a@b.test', { recoveryCode: 'K7QMX-4TPRD' })
})

test('asks again for an incomplete code without calling the server', async () => {
  const { wrapper, complete } = mountStep()

  await wrapper.get('input').setValue('12345')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(complete).not.toHaveBeenCalled()
  expect(wrapper.get('[role="alert"]').text()).toBe('Enter the 6 digits of the code.')
  expectAskedAgain(wrapper.get('input').element)
})

test('asks again for an empty field', async () => {
  const { wrapper, complete } = mountStep()

  await wrapper.get('form').trigger('submit')

  expect(complete).not.toHaveBeenCalled()
  expect(wrapper.find('[role="alert"]').exists()).toBe(true)
})

test('announces a refused code and stays on the step', async () => {
  const { wrapper, complete } = mountStep()
  complete.mockRejectedValue(new ApiError(401, 'E_TWO_FACTOR_INVALID_CODE'))

  await wrapper.get('input').setValue('000000')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.get('[role="alert"]').text()).toContain('This code is not valid')
  expectAskedAgain(wrapper.get('input').element)
  expect(wrapper.emitted('done')).toBeUndefined()
  expect(wrapper.emitted('expired')).toBeUndefined()
})

test('announces too many attempts', async () => {
  const { wrapper, complete } = mountStep()
  complete.mockRejectedValue(new ApiError(429, 'E_TOO_MANY_REQUESTS'))

  await wrapper.get('input').setValue('000000')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.get('[role="alert"]').text()).toBe('Too many attempts. Try again later.')
})

test('reports a sign-in the server no longer waits for', async () => {
  const { wrapper, complete } = mountStep()
  complete.mockRejectedValue(new ApiError(401, 'E_TWO_FACTOR_CHALLENGE_EXPIRED'))

  await wrapper.get('input').setValue('123456')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.emitted('expired')).toHaveLength(1)
  expect(wrapper.emitted('done')).toBeUndefined()
})

test('goes back to the password on request, telling the server to forget the sign-in', async () => {
  const { wrapper } = mountStep()
  const cancel = vi.spyOn(authApi, 'cancelTwoFactor').mockResolvedValue(null)

  await buttonByText(wrapper, 'Back').trigger('click')

  expect(cancel).toHaveBeenCalledOnce()
  expect(wrapper.emitted('back')).toHaveLength(1)
})

test('goes back at once even when the server cannot be told', async () => {
  const { wrapper } = mountStep()
  vi.spyOn(authApi, 'cancelTwoFactor').mockRejectedValue(new ApiError(0, 'E_NETWORK'))

  await buttonByText(wrapper, 'Back').trigger('click')
  await flushPromises()

  expect(wrapper.emitted('back')).toHaveLength(1)
})

test('goes back without waiting for the answer of the server', async () => {
  const { wrapper } = mountStep()
  vi.spyOn(authApi, 'cancelTwoFactor').mockReturnValue(new Promise(() => undefined))

  await buttonByText(wrapper, 'Back').trigger('click')

  expect(wrapper.emitted('back')).toHaveLength(1)
})

test('asks again for a refused recovery code', async () => {
  const { wrapper, complete } = mountStep()
  complete.mockRejectedValue(new ApiError(401, 'E_TWO_FACTOR_INVALID_CODE'))

  await buttonByText(wrapper, 'Use a recovery code').trigger('click')
  await wrapper.get('input').setValue('K7QMX-4TPRD')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.text()).toContain('Recovery code')
  expectAskedAgain(wrapper.get('input').element)
})
