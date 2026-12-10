import { beforeEach, describe, expect, test } from 'vitest'
import type { AuthUser } from '@calepin/shared'
import {
  PENDING_ACCOUNT_UPDATE_KEY,
  applyAccountPreferences,
  hasAccountPreferences,
  needsThemeStep,
  readPendingAccountUpdate,
  sameAccountPreferences,
  themeStepRedirect,
  writePendingAccountUpdate,
} from './account_update'

const user: AuthUser = {
  id: 'u1',
  email: 'alice@example.test',
  emailVerified: true,
  locale: 'en',
  timeZone: 'UTC',
  theme: null,
  themeStepSeen: false,
  plan: 'free',
  createdAt: '2026-01-01T00:00:00.000Z',
}

beforeEach(() => localStorage.clear())

describe('pending account update', () => {
  test('is empty when nothing was written', () => {
    expect(readPendingAccountUpdate(localStorage, 'u1')).toEqual({})
  })

  test('round-trips the preferences of a user', () => {
    writePendingAccountUpdate(localStorage, 'u1', { theme: 'nord', themeStepSeen: true })

    expect(readPendingAccountUpdate(localStorage, 'u1')).toEqual({ theme: 'nord', themeStepSeen: true })
  })

  test("never gives one user's preferences to another", () => {
    writePendingAccountUpdate(localStorage, 'u1', { theme: 'nord' })

    expect(readPendingAccountUpdate(localStorage, 'u2')).toEqual({})
  })

  test('is cleared by empty preferences', () => {
    writePendingAccountUpdate(localStorage, 'u1', { theme: 'nord' })

    writePendingAccountUpdate(localStorage, 'u1', {})

    expect(localStorage.getItem(PENDING_ACCOUNT_UPDATE_KEY)).toBeNull()
  })

  test.each(['not json', 'null', '[]', '{"userId":"u1"}', '{"userId":"u1","input":"nord"}'])(
    'ignores a damaged value (%s)',
    (raw) => {
      localStorage.setItem(PENDING_ACCOUNT_UPDATE_KEY, raw)

      expect(readPendingAccountUpdate(localStorage, 'u1')).toEqual({})
    }
  )

  test('drops an unknown theme and a step that is not seen', () => {
    localStorage.setItem(
      PENDING_ACCOUNT_UPDATE_KEY,
      JSON.stringify({ userId: 'u1', input: { theme: 'dracula', themeStepSeen: false, timeZone: 'UTC' } })
    )

    expect(readPendingAccountUpdate(localStorage, 'u1')).toEqual({})
  })
})

test('tells whether there is something to record', () => {
  expect(hasAccountPreferences({})).toBe(false)
  expect(hasAccountPreferences({ theme: 'calepin' })).toBe(true)
  expect(hasAccountPreferences({ themeStepSeen: true })).toBe(true)
})

describe('applyAccountPreferences', () => {
  test('leaves the profile as it is without preferences', () => {
    expect(applyAccountPreferences(user, {})).toEqual(user)
  })

  test('applies the theme and the seen step over the profile', () => {
    const shown = applyAccountPreferences(user, { theme: 'gruvbox', themeStepSeen: true })

    expect(shown.theme).toBe('gruvbox')
    expect(shown.themeStepSeen).toBe(true)
    expect(shown.email).toBe(user.email)
  })

  test('never marks a seen step as unseen', () => {
    expect(applyAccountPreferences({ ...user, themeStepSeen: true }, { theme: 'nord' }).themeStepSeen).toBe(
      true
    )
  })
})

test('compares preferences by value', () => {
  expect(sameAccountPreferences({ theme: 'nord' }, { theme: 'nord' })).toBe(true)
  expect(sameAccountPreferences({}, {})).toBe(true)
  expect(sameAccountPreferences({ theme: 'nord' }, { theme: 'gruvbox' })).toBe(false)
  expect(sameAccountPreferences({ theme: 'nord' }, { theme: 'nord', themeStepSeen: true })).toBe(false)
})

describe('needsThemeStep', () => {
  test('shows the step to a verified account that has not seen it', () => {
    expect(needsThemeStep({ emailVerified: true, themeStepSeen: false })).toBe(true)
  })

  test('waits for the e-mail address to be verified', () => {
    expect(needsThemeStep({ emailVerified: false, themeStepSeen: false })).toBe(false)
  })

  test('shows it once', () => {
    expect(needsThemeStep({ emailVerified: true, themeStepSeen: true })).toBe(false)
  })
})

describe('themeStepRedirect', () => {
  const fresh = { emailVerified: true, themeStepSeen: false }
  const settled = { emailVerified: true, themeStepSeen: true }

  test('sends a new verified account to the theme step from any signed-in page', () => {
    expect(themeStepRedirect(fresh, 'home')).toBe('welcome')
    expect(themeStepRedirect(fresh, 'settings')).toBe('welcome')
  })

  test('lets the theme step show', () => {
    expect(themeStepRedirect(fresh, 'welcome')).toBeNull()
  })

  test('sends an account that saw the step back to the notes', () => {
    expect(themeStepRedirect(settled, 'welcome')).toBe('home')
  })

  test('leaves the other pages alone once the step was seen or before verification', () => {
    expect(themeStepRedirect(settled, 'home')).toBeNull()
    expect(themeStepRedirect({ emailVerified: false, themeStepSeen: false }, 'home')).toBeNull()
    expect(themeStepRedirect({ emailVerified: false, themeStepSeen: false }, 'welcome')).toBe('home')
  })
})
