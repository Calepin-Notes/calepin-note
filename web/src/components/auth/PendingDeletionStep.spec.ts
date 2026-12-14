import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ApiError } from '@/api/errors'
import { useAuthStore } from '@/stores/auth'
import { buttonByText, mountWithStores } from '@/test/components'
import PendingDeletionStep from './PendingDeletionStep.vue'

const purgeAt = '2027-01-11T10:00:00.000Z'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  vi.restoreAllMocks()
})

function mountStep() {
  const auth = useAuthStore()
  const restore = vi.spyOn(auth, 'restoreAccount').mockResolvedValue()
  const wrapper = mountWithStores(PendingDeletionStep, { purgeAt })
  return { wrapper, restore, auth }
}

test('tells when the account is erased and focuses « Cancel deletion »', () => {
  const { wrapper } = mountStep()

  expect(wrapper.text()).toContain('It will be erased for good on January 11, 2027.')
  expect(document.activeElement?.textContent?.trim()).toBe('Cancel deletion')
})

test('cancels the deletion and reports the sign-in done', async () => {
  const { wrapper, restore } = mountStep()

  await buttonByText(wrapper, 'Cancel deletion').trigger('click')
  await flushPromises()

  expect(restore).toHaveBeenCalledOnce()
  expect(wrapper.emitted('done')).toHaveLength(1)
})

test('goes back to the password once the server forgot the sign-in', async () => {
  const { wrapper, restore } = mountStep()
  restore.mockRejectedValue(new ApiError(401, 'E_ACCOUNT_RESTORE_EXPIRED'))

  await buttonByText(wrapper, 'Cancel deletion').trigger('click')
  await flushPromises()

  expect(wrapper.emitted('expired')).toHaveLength(1)
  expect(wrapper.emitted('done')).toBeUndefined()
})

test('shows any other failure and stays', async () => {
  const { wrapper, restore } = mountStep()
  restore.mockRejectedValue(new ApiError(0, 'E_NETWORK'))

  await buttonByText(wrapper, 'Cancel deletion').trigger('click')
  await flushPromises()

  expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  expect(wrapper.emitted('expired')).toBeUndefined()
})

test('« Back to sign-in » forgets the offer', async () => {
  const { wrapper, auth } = mountStep()
  const forget = vi.spyOn(auth, 'forgetPendingDeletion')

  await buttonByText(wrapper, 'Back to sign-in').trigger('click')

  expect(forget).toHaveBeenCalledOnce()
  expect(wrapper.emitted('back')).toHaveLength(1)
})
