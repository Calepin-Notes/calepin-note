import { vi } from 'vitest'
import type { AuthUser } from '@calepin/shared'
import { authApi } from '@/api/auth'
import { useAuthStore } from '@/stores/auth'
import { deviceTimeZone } from '@/helpers/time_zone'

/** A signed-in profile for the account settings tests. */
export const accountUser: AuthUser = {
  id: 'u1',
  email: 'alice@example.test',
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
  createdAt: '2026-12-12T00:00:00.000Z',
}

/** Signs `profile` in, through the store, as a page load would. */
export async function signInAccount(profile: AuthUser = accountUser): Promise<void> {
  vi.spyOn(authApi, 'me').mockResolvedValue(profile)
  await useAuthStore().load()
}
