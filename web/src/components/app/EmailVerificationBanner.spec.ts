import { afterEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { testI18n } from '@/test/i18n'
import EmailVerificationBanner from './EmailVerificationBanner.vue'

afterEach(() => vi.restoreAllMocks())

function mountBanner(compact: boolean) {
  return mount(EmailVerificationBanner, {
    props: { email: 'alice@example.test', compact },
    global: { plugins: [testI18n()] },
  })
}

function buttonNamed(wrapper: ReturnType<typeof mountBanner>, text: string) {
  const button = wrapper.findAll('button').find((candidate) => candidate.text() === text)
  if (!button) throw new Error(`No button ${text}`)
  return button
}

test('tells the address and cannot be dismissed on a wide screen', () => {
  const wrapper = mountBanner(false)

  expect(wrapper.text()).toContain('alice@example.test')
  expect(wrapper.find('button[aria-label="Hide this message"]').exists()).toBe(false)
})

test('compact: a short text, dismissed by its cross', async () => {
  const wrapper = mountBanner(true)
  expect(wrapper.text()).toContain('Confirm your email')

  await wrapper.get('button[aria-label="Hide this message"]').trigger('click')

  expect(wrapper.emitted('dismiss')).toHaveLength(1)
})

test('compact: says the link was sent again', async () => {
  vi.spyOn(authApi, 'resendVerification').mockResolvedValue(undefined as never)
  const wrapper = mountBanner(true)

  await buttonNamed(wrapper, 'Resend').trigger('click')
  await flushPromises()

  expect(wrapper.text()).toContain('A new link has been sent.')
  expect(wrapper.text()).not.toContain('Resend')
})

test('compact: says why the link was not sent, and can try again', async () => {
  vi.spyOn(authApi, 'resendVerification').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const wrapper = mountBanner(true)

  await buttonNamed(wrapper, 'Resend').trigger('click')
  await flushPromises()

  expect(wrapper.get('[role="alert"]').text()).toContain('The server cannot be reached')
  expect(buttonNamed(wrapper, 'Resend').exists()).toBe(true)
})
