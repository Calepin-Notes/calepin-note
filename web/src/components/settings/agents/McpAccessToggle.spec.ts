import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { accountApi } from '@/api/account'
import { ApiError } from '@/api/errors'
import { accountUser, signInAccount } from '@/test/account'
import { mountWithStores } from '@/test/components'
import { useAuthStore } from '@/stores/auth'
import McpAccessToggle from './McpAccessToggle.vue'

beforeEach(async () => {
  localStorage.clear()
  setActivePinia(createPinia())
  vi.restoreAllMocks()
  await signInAccount()
})
afterEach(() => vi.unstubAllGlobals())

const box = (wrapper: VueWrapper) => wrapper.get<HTMLInputElement>('input[type="checkbox"]')

test('is on by default and cuts the access once the server confirmed it', async () => {
  let answer: () => void = () => undefined
  const update = vi.spyOn(accountApi, 'update').mockReturnValue(
    new Promise((resolve) => {
      answer = () => resolve({ ...accountUser, mcpEnabled: false })
    })
  )
  const wrapper = mountWithStores(McpAccessToggle)
  expect(box(wrapper).element.checked).toBe(true)

  await box(wrapper).setValue(false)
  await flushPromises()
  expect(update).toHaveBeenCalledWith({ mcpEnabled: false })
  expect(box(wrapper).element.disabled).toBe(true)
  expect(wrapper.find('[data-testid="mcp-access-off"]').exists()).toBe(false)

  answer()
  await flushPromises()
  expect(box(wrapper).element.disabled).toBe(false)
  expect(box(wrapper).element.checked).toBe(false)
  expect(wrapper.get('[data-testid="mcp-access-off"]').text()).toContain('your tokens are kept')
  expect(useAuthStore().user?.mcpEnabled).toBe(false)
})

test('goes back to the state of the account when the server did not take the change', async () => {
  vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const wrapper = mountWithStores(McpAccessToggle)

  await box(wrapper).setValue(false)
  await flushPromises()

  expect(box(wrapper).element.checked).toBe(true)
  expect(wrapper.get('[role="alert"]').text()).toContain('cannot be reached')
  expect(useAuthStore().user?.mcpEnabled).toBe(true)
})

test('cannot be changed offline', () => {
  vi.stubGlobal('navigator', { ...navigator, onLine: false })

  const wrapper = mountWithStores(McpAccessToggle)

  expect(box(wrapper).element.disabled).toBe(true)
  expect(wrapper.text()).toContain('Changing this needs a connection.')
})
