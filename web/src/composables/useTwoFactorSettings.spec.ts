import { beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { AuthUser } from '@calepin/shared'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { twoFactorApi } from '@/api/two_factor'
import { useAuthStore } from '@/stores/auth'
import { resetTheme } from '@/composables/useTheme'
import { deviceTimeZone } from '@/helpers/time_zone'
import { useTwoFactorSettings } from './useTwoFactorSettings'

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

/** A signed-in account whose profile the server answers as given from now on. */
async function signedIn(profile: AuthUser = user) {
  const me = vi.spyOn(authApi, 'me').mockResolvedValue(profile)
  await useAuthStore().load()
  return me
}

beforeEach(() => {
  localStorage.clear()
  resetTheme()
  setActivePinia(createPinia())
  vi.restoreAllMocks()
})

test('is off without a signed-in user', () => {
  expect(useTwoFactorSettings().enabled.value).toBe(false)
})

test('starting the enrolment answers the secret and turns nothing on', async () => {
  await signedIn()
  const answer = { secret: 'JBSWY3DPEHPK3PXP', otpauthUrl: 'otpauth://totp/x' }
  const setup = vi.spyOn(twoFactorApi, 'setup').mockResolvedValue(answer)
  const settings = useTwoFactorSettings()

  expect(await settings.setup('pw')).toEqual(answer)

  expect(setup).toHaveBeenCalledExactlyOnceWith({ password: 'pw' })
  expect(settings.enabled.value).toBe(false)
})

test('confirming turns it on in the profile and answers the recovery codes', async () => {
  const me = await signedIn()
  me.mockResolvedValue({ ...user, twoFactorEnabled: true })
  vi.spyOn(twoFactorApi, 'confirm').mockResolvedValue({ recoveryCodes: ['AAAAA-BBBBB'] })
  const settings = useTwoFactorSettings()

  const codes = await settings.confirm('123456')

  expect(codes).toEqual(['AAAAA-BBBBB'])
  expect(settings.enabled.value).toBe(true)
  await vi.waitFor(() => expect(me).toHaveBeenCalledTimes(2))
})

test('a refused confirmation leaves it off', async () => {
  await signedIn()
  vi.spyOn(twoFactorApi, 'confirm').mockRejectedValue(new ApiError(401, 'E_TWO_FACTOR_INVALID_CODE'))
  const settings = useTwoFactorSettings()

  await expect(settings.confirm('000000')).rejects.toMatchObject({ code: 'E_TWO_FACTOR_INVALID_CODE' })

  expect(settings.enabled.value).toBe(false)
})

test('new recovery codes leave it on', async () => {
  await signedIn({ ...user, twoFactorEnabled: true })
  const regenerate = vi
    .spyOn(twoFactorApi, 'regenerateRecoveryCodes')
    .mockResolvedValue({ recoveryCodes: ['CCCCC-DDDDD'] })
  const settings = useTwoFactorSettings()

  expect(await settings.regenerate({ password: 'pw', code: '123456' })).toEqual(['CCCCC-DDDDD'])

  expect(regenerate).toHaveBeenCalledExactlyOnceWith({ password: 'pw', code: '123456' })
  expect(settings.enabled.value).toBe(true)
})

test('turning it off shows it off in the profile', async () => {
  const me = await signedIn({ ...user, twoFactorEnabled: true })
  me.mockResolvedValue(user)
  const disable = vi.spyOn(twoFactorApi, 'disable').mockResolvedValue(null)
  const settings = useTwoFactorSettings()

  await settings.disable({ password: 'pw', recoveryCode: 'K7QMX-4TPRD' })

  expect(disable).toHaveBeenCalledExactlyOnceWith({ password: 'pw', recoveryCode: 'K7QMX-4TPRD' })
  expect(settings.enabled.value).toBe(false)
})

test('a refusal saying it is already on corrects the profile shown', async () => {
  const me = await signedIn()
  me.mockResolvedValue({ ...user, twoFactorEnabled: true })
  vi.spyOn(twoFactorApi, 'setup').mockRejectedValue(new ApiError(409, 'E_TWO_FACTOR_ALREADY_ENABLED'))
  const settings = useTwoFactorSettings()

  await expect(settings.setup('pw')).rejects.toMatchObject({ code: 'E_TWO_FACTOR_ALREADY_ENABLED' })

  expect(settings.enabled.value).toBe(true)
})

test('a refusal saying it is off corrects the profile shown', async () => {
  const me = await signedIn({ ...user, twoFactorEnabled: true })
  me.mockResolvedValue(user)
  vi.spyOn(twoFactorApi, 'disable').mockRejectedValue(new ApiError(409, 'E_TWO_FACTOR_NOT_ENABLED'))
  const settings = useTwoFactorSettings()

  await expect(settings.disable({ password: 'pw', code: '123456' })).rejects.toMatchObject({
    code: 'E_TWO_FACTOR_NOT_ENABLED',
  })

  expect(settings.enabled.value).toBe(false)
})

test('an expired setup leaves it off and changes nothing in the profile', async () => {
  const me = await signedIn()
  vi.spyOn(twoFactorApi, 'confirm').mockRejectedValue(new ApiError(409, 'E_TWO_FACTOR_SETUP_EXPIRED'))
  const settings = useTwoFactorSettings()

  await expect(settings.confirm('123456')).rejects.toMatchObject({ code: 'E_TWO_FACTOR_SETUP_EXPIRED' })

  expect(settings.enabled.value).toBe(false)
  expect(me).toHaveBeenCalledTimes(1)
})
