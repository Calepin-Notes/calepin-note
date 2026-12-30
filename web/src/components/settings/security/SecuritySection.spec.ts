import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { AuthUser } from '@calepin/shared'
import { authApi } from '@/api/auth'
import { twoFactorApi } from '@/api/two_factor'
import { useAuthStore } from '@/stores/auth'
import { resetTheme } from '@/composables/useTheme'
import { deviceTimeZone } from '@/helpers/time_zone'
import { buttonByText, dialogButton, mountWithStores } from '@/test/components'
import SecuritySection from './SecuritySection.vue'

const user: AuthUser = {
  id: 'u1',
  email: 'a@b.test',
  emailVerified: true,
  verificationExempt: false,
  locale: 'en',
  timeZone: deviceTimeZone() ?? 'UTC',
  theme: 'calepin',
  themeStepSeen: true,
  twoFactorEnabled: false,
  mcpEnabled: true,
  onboardingCompleted: true,
  lastSeenVersion: null,
  plan: 'free',
  createdAt: '2026-12-08T00:00:00.000Z',
}

beforeEach(() => {
  localStorage.clear()
  resetTheme()
  setActivePinia(createPinia())
  vi.restoreAllMocks()
})
afterEach(() => vi.restoreAllMocks())

async function mountSection(profile: AuthUser | null = user) {
  const me = vi.spyOn(authApi, 'me')
  if (profile) {
    me.mockResolvedValue(profile)
    await useAuthStore().load()
  }
  const wrapper = mountWithStores(SecuritySection)
  await flushPromises()
  return { wrapper, me }
}

const status = (wrapper: Awaited<ReturnType<typeof mountSection>>['wrapper']) =>
  wrapper.get('[data-testid="two-factor-status"]').text()
const buttons = (wrapper: Awaited<ReturnType<typeof mountSection>>['wrapper']) =>
  wrapper
    .get('[data-testid="security-section"]')
    .findAll('button')
    .map((button) => button.text())

test('explains two-factor authentication and offers to turn it on when it is off', async () => {
  const { wrapper } = await mountSection()

  expect(wrapper.get('h2').text()).toBe('Security')
  expect(wrapper.text()).toContain('authenticator app')
  expect(status(wrapper)).toBe('Two-factor authentication is off.')
  expect(buttons(wrapper)).toEqual(['Turn on'])
})

test('shows it on, with new recovery codes and turning it off', async () => {
  const { wrapper } = await mountSection({ ...user, twoFactorEnabled: true })

  expect(status(wrapper)).toBe('Two-factor authentication is on.')
  expect(buttons(wrapper)).toEqual(['New recovery codes', 'Turn off'])
})

test('shows it off without a signed-in user', async () => {
  const { wrapper } = await mountSection(null)

  expect(status(wrapper)).toBe('Two-factor authentication is off.')
})

test('offers nothing offline, and again once the network is back', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const { wrapper } = await mountSection()

  expect(buttons(wrapper)).toEqual([])
  expect(wrapper.text()).toContain('Not available offline')

  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  window.dispatchEvent(new Event('online'))
  await flushPromises()

  expect(buttons(wrapper)).toEqual(['Turn on'])
})

test('turns it on through the dialog: the section says so while the codes are shown', async () => {
  const { wrapper, me } = await mountSection()
  me.mockResolvedValue({ ...user, twoFactorEnabled: true })
  vi.spyOn(twoFactorApi, 'setup').mockResolvedValue({ secret: 'JBSWY3DPEHPK3PXP', otpauthUrl: 'otpauth://x' })
  vi.spyOn(twoFactorApi, 'confirm').mockResolvedValue({ recoveryCodes: ['AAAAA-BBBBB'] })

  await buttonByText(wrapper, 'Turn on').trigger('click')
  await wrapper.get('dialog input[type="password"]').setValue('secret-password')
  await dialogButton(wrapper, 'Continue').trigger('click')
  await flushPromises()
  await wrapper.get('[data-testid="two-factor-enrolment"] input').setValue('123456')
  await dialogButton(wrapper, 'Turn on').trigger('click')
  await flushPromises()

  expect(wrapper.findAll('[data-testid="recovery-code"]').map((item) => item.text())).toEqual(['AAAAA-BBBBB'])
  expect(status(wrapper)).toBe('Two-factor authentication is on.')
  expect(useAuthStore().user?.twoFactorEnabled).toBe(true)

  await dialogButton(wrapper, 'I saved them').trigger('click')
  await flushPromises()

  expect(wrapper.find('[data-testid="recovery-code"]').exists()).toBe(false)
  expect(buttons(wrapper)).toEqual(['New recovery codes', 'Turn off'])
})

test('creates new recovery codes through its dialog', async () => {
  const { wrapper } = await mountSection({ ...user, twoFactorEnabled: true })
  const regenerate = vi
    .spyOn(twoFactorApi, 'regenerateRecoveryCodes')
    .mockResolvedValue({ recoveryCodes: ['CCCCC-DDDDD'] })

  await buttonByText(wrapper, 'New recovery codes').trigger('click')
  await wrapper.get('dialog input[type="password"]').setValue('secret-password')
  await wrapper.get('dialog input[type="text"]').setValue('123456')
  await dialogButton(wrapper, 'Create new codes').trigger('click')
  await flushPromises()

  expect(regenerate).toHaveBeenCalledExactlyOnceWith({ password: 'secret-password', code: '123456' })
  expect(wrapper.findAll('[data-testid="recovery-code"]').map((item) => item.text())).toEqual(['CCCCC-DDDDD'])
  expect(status(wrapper)).toBe('Two-factor authentication is on.')
})

test('turns it off through its dialog', async () => {
  const { wrapper, me } = await mountSection({ ...user, twoFactorEnabled: true })
  me.mockResolvedValue(user)
  const disable = vi.spyOn(twoFactorApi, 'disable').mockResolvedValue(null)

  await buttonByText(wrapper, 'Turn off').trigger('click')
  expect(wrapper.text()).toContain('Signing in will only ask for your password')
  await wrapper.get('dialog input[type="password"]').setValue('secret-password')
  await wrapper.get('dialog input[type="text"]').setValue('123456')
  await dialogButton(wrapper, 'Turn off').trigger('click')
  await flushPromises()

  expect(disable).toHaveBeenCalledExactlyOnceWith({ password: 'secret-password', code: '123456' })
  expect(status(wrapper)).toBe('Two-factor authentication is off.')
  expect(buttons(wrapper)).toEqual(['Turn on'])
})
