import { nextTick } from 'vue'
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { freeAttachmentLimits, type AuthUser } from '@calepin/shared'
import type { ThemeFamily } from '@calepin/shared/brand'
import { accountApi } from '@/api/account'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { resetTheme, useTheme } from '@/composables/useTheme'
import { readPendingAccountUpdate } from '@/helpers/account_update'
import { readCachedUser } from '@/helpers/cached_user'
import { themeFamilyStorageKey, themeStorageKey } from '@/helpers/theme'
import { accountUser, signInAccount } from '@/test/account'
import { useAuthStore } from './auth'

/**
 * A color theme picked on another device or in another tab shows here at
 * once (issue #130), and so do the access of the agents (issue #85) and the
 * plan of the account (issue #502).
 */

const withTheme = (theme: ThemeFamily | null): AuthUser => ({ ...accountUser, theme })

const settle = async () => {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve))
}

let pinia: Pinia

beforeEach(async () => {
  localStorage.clear()
  resetTheme()
  pinia = createPinia()
  setActivePinia(pinia)
  vi.restoreAllMocks()
  await signInAccount(withTheme('calepin'))
  await settle()
})
afterEach(() => disposePinia(pinia))

/** Another tab wrote its theme: the browser tells the others with a `storage` event. */
function pickedInAnotherTab(theme: ThemeFamily, stored: ThemeFamily = theme): void {
  localStorage.setItem(themeFamilyStorageKey, JSON.stringify(stored))
  window.dispatchEvent(
    new StorageEvent('storage', { key: themeFamilyStorageKey, newValue: JSON.stringify(theme) })
  )
}

test('takes the theme picked on another device, and records nothing back', async () => {
  const update = vi.spyOn(accountApi, 'update')
  vi.spyOn(authApi, 'me').mockResolvedValue(withTheme('nord'))

  await useAuthStore().refreshAccount()
  await settle()

  expect(useTheme().family.value).toBe('nord')
  expect(useAuthStore().user?.theme).toBe('nord')
  expect(readCachedUser(localStorage)?.theme).toBe('nord')
  expect(update).not.toHaveBeenCalled()
})

test('leaves the language and the light or dark mode alone', async () => {
  useTheme().setPreference('dark')
  vi.spyOn(authApi, 'me').mockResolvedValue({ ...withTheme('nord'), locale: 'fr' })

  await useAuthStore().refreshAccount()

  expect(useTheme().preference.value).toBe('dark')
  expect(useAuthStore().user?.locale).toBe('en')
})

test('a choice of this device still to send wins over the one of the account', async () => {
  vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  useTheme().setFamily('gruvbox')
  await settle()
  vi.spyOn(authApi, 'me').mockResolvedValue(withTheme('nord'))

  await useAuthStore().refreshAccount()
  await settle()

  expect(useTheme().family.value).toBe('gruvbox')
  expect(readPendingAccountUpdate(localStorage, accountUser.id).theme).toBe('gruvbox')
})

test('a choice made and recorded while the profile was read is not undone by the older answer', async () => {
  let answer: (profile: AuthUser) => void = () => undefined
  const me = vi
    .spyOn(authApi, 'me')
    .mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
    .mockResolvedValue(withTheme('gruvbox'))
  vi.spyOn(accountApi, 'update').mockResolvedValue(withTheme('gruvbox'))
  const calls = me.mock.calls.length
  const refreshed = useAuthStore().refreshAccount()
  await settle()
  useTheme().setFamily('gruvbox')
  await settle()

  answer(withTheme('nord'))
  await refreshed
  await settle()

  expect(useTheme().family.value).toBe('gruvbox')
  expect(me.mock.calls.length - calls).toBe(2)
})

test('two signals in a row end on the last theme, one request at a time', async () => {
  const answers: Array<(profile: AuthUser) => void> = []
  const me = vi.spyOn(authApi, 'me').mockImplementation(() => new Promise((resolve) => answers.push(resolve)))
  const first = useAuthStore().refreshAccount()
  await settle()
  const second = useAuthStore().refreshAccount()
  await settle()
  expect(answers).toHaveLength(1)

  answers[0]?.(withTheme('nord'))
  await settle()
  answers[1]?.(withTheme('solarized'))
  await Promise.all([first, second])

  expect(me).toHaveBeenCalled()
  expect(useTheme().family.value).toBe('solarized')
})

test("ignores another account's profile, and a server out of reach", async () => {
  vi.spyOn(authApi, 'me')
    .mockResolvedValueOnce({ ...withTheme('nord'), id: 'someone-else' })
    .mockRejectedValueOnce(new ApiError(0, 'E_NETWORK'))

  await useAuthStore().refreshAccount()
  await useAuthStore().refreshAccount()

  expect(useTheme().family.value).toBe('calepin')
})

test('follows a theme picked in another tab without recording it a second time', async () => {
  const update = vi.spyOn(accountApi, 'update')

  pickedInAnotherTab('nord')
  await settle()

  expect(useTheme().family.value).toBe('nord')
  expect(useAuthStore().user?.theme).toBe('nord')
  expect(update).not.toHaveBeenCalled()
})

test('a late event never brings an older theme back, nor writes it over the newer one', async () => {
  pickedInAnotherTab('nord', 'gruvbox')
  await settle()

  expect(useTheme().family.value).toBe('gruvbox')
  expect(localStorage.getItem(themeFamilyStorageKey)).toBe('"gruvbox"')
})

test('light or dark picked in another tab stays there', async () => {
  window.dispatchEvent(new StorageEvent('storage', { key: themeStorageKey, newValue: '"dark"' }))
  await settle()

  expect(useTheme().preference.value).toBe('system')
})

test('takes the access of the agents cut on another device, even with a theme still to send', async () => {
  vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  useTheme().setFamily('gruvbox')
  await settle()
  vi.spyOn(authApi, 'me').mockResolvedValue({ ...withTheme('nord'), mcpEnabled: false })

  await useAuthStore().refreshAccount()

  expect(useAuthStore().user?.mcpEnabled).toBe(false)
  expect(readCachedUser(localStorage)?.mcpEnabled).toBe(false)
  expect(useTheme().family.value).toBe('gruvbox')
})

test('records the access of the agents, taking nothing else from the answer', async () => {
  vi.spyOn(accountApi, 'update').mockResolvedValue({ ...withTheme('nord'), mcpEnabled: false })

  await useAuthStore().setMcpEnabled(false)

  expect(useAuthStore().user).toMatchObject({ mcpEnabled: false, theme: 'calepin' })
  expect(readCachedUser(localStorage)?.mcpEnabled).toBe(false)
})

test('a change the server did not take is thrown and changes nothing', async () => {
  vi.spyOn(accountApi, 'update').mockRejectedValue(new ApiError(0, 'E_NETWORK'))

  await expect(useAuthStore().setMcpEnabled(false)).rejects.toBeInstanceOf(ApiError)

  expect(useAuthStore().user?.mcpEnabled).toBe(true)
})

test('takes the plan changed elsewhere with its image limits, then goes back to those of the free plan', async () => {
  const auth = useAuthStore()
  const attachmentLimits = { maxFileBytes: 10 * 1024 ** 2, storageQuotaBytes: 2 * 1024 ** 3 }
  const me = vi.spyOn(authApi, 'me').mockResolvedValue({ ...accountUser, plan: 'pro', attachmentLimits })

  await auth.refreshAccount()

  expect(auth.user).toMatchObject({ plan: 'pro', attachmentLimits })
  expect(readCachedUser(localStorage)).toMatchObject({ plan: 'pro', attachmentLimits })

  me.mockResolvedValue({ ...accountUser, attachmentLimits: freeAttachmentLimits })
  await auth.refreshAccount()

  expect(auth.user).toMatchObject({ plan: 'free', attachmentLimits: freeAttachmentLimits })
})
