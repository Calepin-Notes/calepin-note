import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { AuthUser } from '@calepin/shared'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { testI18n } from '@/test/i18n'
import { buttonByText, dialogButton } from '@/test/components'
import { useAuthStore } from '@/stores/auth'
import { useAccountDeletionStore } from '@/stores/account_deletion'
import { resetTheme } from '@/composables/useTheme'
import { deviceTimeZone } from '@/helpers/time_zone'
import { expectAskedAgain } from '@/test/focus'
import DeleteAccountSection from './DeleteAccountSection.vue'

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

const purgeAt = '2027-01-11T10:00:00.000Z'

beforeEach(() => {
  localStorage.clear()
  resetTheme()
  setActivePinia(createPinia())
  vi.restoreAllMocks()
})
afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

async function mountSection(profile: AuthUser = user) {
  vi.spyOn(authApi, 'me').mockResolvedValue(profile)
  await useAuthStore().load()
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/settings', name: 'settings', component: { render: () => null } },
      { path: '/login', name: 'login', component: { render: () => null } },
    ],
  })
  await router.push('/settings')
  const remove = vi.spyOn(useAccountDeletionStore(), 'deleteAccount').mockResolvedValue(purgeAt)
  const wrapper = mount(DeleteAccountSection, {
    global: { plugins: [testI18n(), router] },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router, remove }
}

type Section = Awaited<ReturnType<typeof mountSection>>['wrapper']

async function openDialog(wrapper: Section) {
  await buttonByText(wrapper, 'Delete my account').trigger('click')
  await flushPromises()
}

async function continuePastWarning(wrapper: Section) {
  await dialogButton(wrapper, 'I understand, continue').trigger('click')
  await flushPromises()
}

test('explains what is lost and the grace period', async () => {
  const { wrapper } = await mountSection()

  expect(wrapper.text()).toContain('Delete account')
  expect(wrapper.text()).toContain('30 days to change your mind')
})

test('asks for nothing before the warning is acknowledged', async () => {
  const { wrapper } = await mountSection()

  await openDialog(wrapper)

  expect(wrapper.find('input[type="password"]').exists()).toBe(false)
  expect(wrapper.text()).toContain('erased for good after 30 days')
  expect(wrapper.get('dialog').text()).toContain('The account a@b.test and all its data')
})

test('deletes with the password once confirmed, then goes to the sign-in page', async () => {
  const { wrapper, router, remove } = await mountSection()
  await openDialog(wrapper)
  await continuePastWarning(wrapper)

  await wrapper.get('input[type="password"]').setValue('secret-password')
  expect(dialogButton(wrapper, 'Delete my account for good').classes()).toContain('bg-danger')
  await dialogButton(wrapper, 'Delete my account for good').trigger('click')
  await flushPromises()

  expect(remove).toHaveBeenCalledExactlyOnceWith({ password: 'secret-password' })
  expect(router.currentRoute.value.name).toBe('login')
  expect(router.currentRoute.value.query.deleted).toBe(purgeAt)
})

test('cannot be confirmed without a password', async () => {
  const { wrapper, remove } = await mountSection()
  await openDialog(wrapper)
  await continuePastWarning(wrapper)

  const submit = dialogButton(wrapper, 'Delete my account for good')

  expect(submit.attributes('disabled')).toBeDefined()
  expect(remove).not.toHaveBeenCalled()
})

test('asks for a code too when two-factor authentication is on', async () => {
  const { wrapper, remove } = await mountSection({ ...user, twoFactorEnabled: true })
  await openDialog(wrapper)
  await continuePastWarning(wrapper)

  await wrapper.get('input[type="password"]').setValue('secret-password')
  await wrapper.get('dialog input[type="text"]').setValue('123 456')
  await dialogButton(wrapper, 'Delete my account for good').trigger('click')
  await flushPromises()

  expect(remove).toHaveBeenCalledExactlyOnceWith({ password: 'secret-password', code: '123456' })
})

test('refuses a malformed code without calling the server', async () => {
  const { wrapper, remove } = await mountSection({ ...user, twoFactorEnabled: true })
  await openDialog(wrapper)
  await continuePastWarning(wrapper)

  await wrapper.get('input[type="password"]').setValue('secret-password')
  await wrapper.get('dialog input[type="text"]').setValue('12')
  await dialogButton(wrapper, 'Delete my account for good').trigger('click')
  await flushPromises()

  expect(remove).not.toHaveBeenCalled()
  expect(wrapper.get('dialog').text()).toContain('Enter the 6 digits of the code.')
  expectAskedAgain(wrapper.get<HTMLInputElement>('dialog input[type="text"]').element)
})

test('shows a wrong password and stays on the page', async () => {
  const { wrapper, router, remove } = await mountSection()
  remove.mockRejectedValue(new ApiError(400, 'E_INVALID_CREDENTIALS'))
  await openDialog(wrapper)
  await continuePastWarning(wrapper)

  await wrapper.get('input[type="password"]').setValue('wrong-password')
  await dialogButton(wrapper, 'Delete my account for good').trigger('click')
  await flushPromises()

  expect(wrapper.get('dialog').text()).toContain('Incorrect password.')
  expectAskedAgain(wrapper.get<HTMLInputElement>('input[type="password"]').element)
  expect(router.currentRoute.value.name).toBe('settings')
})

test('is not offered offline', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const { wrapper } = await mountSection()

  expect(wrapper.text()).toContain('Not available offline')
  expect(wrapper.findAll('button').some((button) => button.text() === 'Delete my account')).toBe(false)
})
