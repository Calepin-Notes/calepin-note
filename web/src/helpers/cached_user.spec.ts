import { beforeEach, describe, expect, test } from 'vitest'
import type { AuthUser } from '@calepin/shared'
import {
  CACHED_USER_KEY,
  hasPendingLogout,
  isSessionChangeElsewhere,
  readCachedUser,
  setPendingLogout,
  writeCachedUser,
} from './cached_user'

const user: AuthUser = {
  id: 'u1',
  email: 'alice@example.test',
  emailVerified: true,
  verificationExempt: false,
  locale: 'fr',
  timeZone: 'UTC',
  theme: 'calepin',
  themeStepSeen: true,
  onboardingCompleted: true,
  lastSeenVersion: '0.4.0',
  twoFactorEnabled: false,
  mcpEnabled: true,
  plan: 'free',
  createdAt: '2026-01-01T00:00:00.000Z',
}

beforeEach(() => localStorage.clear())

test('round-trips the cached profile', () => {
  writeCachedUser(localStorage, user)
  expect(readCachedUser(localStorage)).toEqual(user)
})

test('reads a profile cached before two-factor authentication existed as an account without it', () => {
  const older: Partial<AuthUser> = { ...user }
  delete older.twoFactorEnabled
  localStorage.setItem(CACHED_USER_KEY, JSON.stringify(older))

  expect(readCachedUser(localStorage)).toEqual({ ...user, twoFactorEnabled: false })
})

test('reads a profile cached before accounts had a theme as an account that saw the theme step', () => {
  const older: Partial<AuthUser> = { ...user }
  delete older.theme
  delete older.themeStepSeen
  localStorage.setItem(CACHED_USER_KEY, JSON.stringify(older))

  expect(readCachedUser(localStorage)).toEqual({ ...user, theme: null, themeStepSeen: true })
})

test('keeps a cached verification exemption and reads a missing one as none', () => {
  writeCachedUser(localStorage, { ...user, verificationExempt: true })
  expect(readCachedUser(localStorage)?.verificationExempt).toBe(true)

  const older: Partial<AuthUser> = { ...user }
  delete older.verificationExempt
  localStorage.setItem(CACHED_USER_KEY, JSON.stringify(older))
  expect(readCachedUser(localStorage)?.verificationExempt).toBe(false)
})

test('keeps the cached theme and theme step, and drops an unknown theme', () => {
  writeCachedUser(localStorage, { ...user, theme: 'nord', themeStepSeen: false })
  expect(readCachedUser(localStorage)).toMatchObject({ theme: 'nord', themeStepSeen: false })

  localStorage.setItem(CACHED_USER_KEY, JSON.stringify({ ...user, theme: 'dracula' }))
  expect(readCachedUser(localStorage)?.theme).toBeNull()
})

test('reads a profile cached before the first-launch assistant as an account that completed it', () => {
  const older: Partial<AuthUser> = { ...user }
  delete older.onboardingCompleted
  localStorage.setItem(CACHED_USER_KEY, JSON.stringify(older))

  expect(readCachedUser(localStorage)?.onboardingCompleted).toBe(true)
})

test('keeps a cached assistant still to show', () => {
  writeCachedUser(localStorage, { ...user, onboardingCompleted: false })

  expect(readCachedUser(localStorage)?.onboardingCompleted).toBe(false)
})

test('clears the cache', () => {
  writeCachedUser(localStorage, user)
  writeCachedUser(localStorage, null)
  expect(readCachedUser(localStorage)).toBeNull()
})

test('ignores corrupt or foreign values', () => {
  localStorage.setItem(CACHED_USER_KEY, '{not json')
  expect(readCachedUser(localStorage)).toBeNull()
  localStorage.setItem(CACHED_USER_KEY, JSON.stringify({ ...user, locale: 'de' }))
  expect(readCachedUser(localStorage)).toBeNull()
})

test('remembers a pending logout until it is cleared', () => {
  expect(hasPendingLogout(localStorage)).toBe(false)
  setPendingLogout(localStorage, true)
  expect(hasPendingLogout(localStorage)).toBe(true)
  setPendingLogout(localStorage, false)
  expect(hasPendingLogout(localStorage)).toBe(false)
})

describe('isSessionChangeElsewhere', () => {
  const event = (key: string | null, newValue: string | null) => ({ key, newValue })

  test('another tab signing out or signing in as someone else changes the session', () => {
    expect(isSessionChangeElsewhere('u1', event(CACHED_USER_KEY, null))).toBe(true)
    expect(
      isSessionChangeElsewhere('u1', event(CACHED_USER_KEY, JSON.stringify({ ...user, id: 'u2' })))
    ).toBe(true)
    expect(isSessionChangeElsewhere('u1', event(null, null))).toBe(true)
  })

  test('the same user written again, another key or a signed-out tab change nothing', () => {
    expect(
      isSessionChangeElsewhere('u1', event(CACHED_USER_KEY, JSON.stringify({ ...user, locale: 'en' })))
    ).toBe(false)
    expect(isSessionChangeElsewhere('u1', event('other', null))).toBe(false)
    expect(isSessionChangeElsewhere(null, event(CACHED_USER_KEY, null))).toBe(false)
  })

  test('a plan this version does not know changes nothing', () => {
    const later = JSON.stringify({ ...user, plan: 'team' })
    expect(isSessionChangeElsewhere('u1', event(CACHED_USER_KEY, later))).toBe(false)
  })

  test('an unreadable profile counts as a change', () => {
    expect(isSessionChangeElsewhere('u1', event(CACHED_USER_KEY, '{oops'))).toBe(true)
  })
})

test('a profile cached before the news of each version existed has seen none', () => {
  const older: Partial<AuthUser> = { ...user }
  delete older.lastSeenVersion
  localStorage.setItem(CACHED_USER_KEY, JSON.stringify(older))

  expect(readCachedUser(localStorage)?.lastSeenVersion).toBeNull()
})

test('a profile cached before the agents switch existed has the access on', () => {
  const older: Partial<AuthUser> = { ...user }
  delete older.mcpEnabled
  localStorage.setItem(CACHED_USER_KEY, JSON.stringify(older))
  expect(readCachedUser(localStorage)?.mcpEnabled).toBe(true)

  writeCachedUser(localStorage, { ...user, mcpEnabled: false })
  expect(readCachedUser(localStorage)?.mcpEnabled).toBe(false)
})

test('keeps the cached assistant settings, none for a profile cached before they existed', () => {
  const assistantSettings = { provider: 'groq' as const, models: { groq: 'llama' } }

  writeCachedUser(localStorage, { ...user, assistantSettings })
  expect(readCachedUser(localStorage)?.assistantSettings).toEqual(assistantSettings)

  writeCachedUser(localStorage, user)
  expect(readCachedUser(localStorage)?.assistantSettings).toBeUndefined()

  const invalid = { provider: 'other', models: {} } as unknown as typeof assistantSettings
  writeCachedUser(localStorage, { ...user, assistantSettings: invalid })
  expect(readCachedUser(localStorage)?.assistantSettings).toBeNull()
})

test('keeps the cached image limits of the plan, and drops unreadable ones', () => {
  const attachmentLimits = { maxFileBytes: 10, storageQuotaBytes: 200 }
  writeCachedUser(localStorage, { ...user, plan: 'pro', attachmentLimits })
  expect(readCachedUser(localStorage)).toEqual({ ...user, plan: 'pro', attachmentLimits })

  localStorage.setItem(CACHED_USER_KEY, JSON.stringify({ ...user, attachmentLimits: { maxFileBytes: 'x' } }))
  expect(readCachedUser(localStorage)).toEqual(user)
})

test('reads a plan this version does not know as the free one, with its cached limits', () => {
  const attachmentLimits = { maxFileBytes: 10, storageQuotaBytes: 200 }
  localStorage.setItem(CACHED_USER_KEY, JSON.stringify({ ...user, plan: 'team', attachmentLimits }))

  expect(readCachedUser(localStorage)).toEqual({ ...user, plan: 'free', attachmentLimits })
})
