import { beforeEach, describe, expect, test } from 'vitest'
import type { AuthUser } from '@calepin/shared'
import {
  THEME_OWNER_KEY,
  adoptsDeviceTheme,
  pendingAccountUpdateKey,
  readThemeOwner,
  themeStepQuery,
  writeThemeOwner,
  applyAccountPreferences,
  hasAccountPreferences,
  needsOnboarding,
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
  verificationExempt: false,
  locale: 'en',
  timeZone: 'UTC',
  theme: null,
  themeStepSeen: false,
  onboardingCompleted: false,
  lastSeenVersion: null,
  twoFactorEnabled: false,
  mcpEnabled: true,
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

  test("keeps one user's preferences while another user writes and clears theirs", () => {
    writePendingAccountUpdate(localStorage, 'u1', { theme: 'nord', themeStepSeen: true })

    writePendingAccountUpdate(localStorage, 'u2', { theme: 'gruvbox' })
    writePendingAccountUpdate(localStorage, 'u2', {})

    expect(readPendingAccountUpdate(localStorage, 'u1')).toEqual({ theme: 'nord', themeStepSeen: true })
    expect(readPendingAccountUpdate(localStorage, 'u2')).toEqual({})
  })

  test('is cleared by empty preferences', () => {
    writePendingAccountUpdate(localStorage, 'u1', { theme: 'nord' })

    writePendingAccountUpdate(localStorage, 'u1', {})

    expect(localStorage.getItem(pendingAccountUpdateKey('u1'))).toBeNull()
  })

  test.each(['not json', 'null', '[]', '"nord"', '{"input":{"theme":"nord"}}'])(
    'ignores a damaged value (%s)',
    (raw) => {
      localStorage.setItem(pendingAccountUpdateKey('u1'), raw)

      expect(readPendingAccountUpdate(localStorage, 'u1')).toEqual({})
    }
  )

  test('drops an unknown theme and a step that is not seen', () => {
    localStorage.setItem(
      pendingAccountUpdateKey('u1'),
      JSON.stringify({ theme: 'dracula', themeStepSeen: false, timeZone: 'UTC' })
    )

    expect(readPendingAccountUpdate(localStorage, 'u1')).toEqual({})
  })

  test('keeps a language waiting and drops an unknown one', () => {
    writePendingAccountUpdate(localStorage, 'u1', { locale: 'fr' })
    expect(readPendingAccountUpdate(localStorage, 'u1')).toEqual({ locale: 'fr' })

    localStorage.setItem(pendingAccountUpdateKey('u1'), JSON.stringify({ locale: 'de' }))
    expect(readPendingAccountUpdate(localStorage, 'u1')).toEqual({})
  })
})

test('keeps the version seen waiting and drops what is not a version', () => {
  writePendingAccountUpdate(localStorage, 'u1', { lastSeenVersion: '0.4.0' })
  expect(readPendingAccountUpdate(localStorage, 'u1')).toEqual({ lastSeenVersion: '0.4.0' })

  localStorage.setItem(pendingAccountUpdateKey('u1'), JSON.stringify({ lastSeenVersion: 'latest' }))
  expect(readPendingAccountUpdate(localStorage, 'u1')).toEqual({})
})

test('the version seen moves forward on the profile, never back', () => {
  const seen = { ...user, lastSeenVersion: '0.5.0' }

  expect(applyAccountPreferences(seen, { lastSeenVersion: '0.6.0' }).lastSeenVersion).toBe('0.6.0')
  expect(applyAccountPreferences(seen, { lastSeenVersion: '0.4.0' }).lastSeenVersion).toBe('0.5.0')
  expect(applyAccountPreferences(seen, { theme: 'nord' }).lastSeenVersion).toBe('0.5.0')
})

test('tells whether there is something to record', () => {
  expect(hasAccountPreferences({ lastSeenVersion: '0.4.0' })).toBe(true)
  expect(hasAccountPreferences({ locale: 'fr' })).toBe(true)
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

  test('applies the language over the profile', () => {
    expect(applyAccountPreferences(user, { locale: 'fr' }).locale).toBe('fr')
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
  expect(sameAccountPreferences({ locale: 'fr' }, { locale: 'fr' })).toBe(true)
  expect(sameAccountPreferences({ locale: 'fr' }, { locale: 'en' })).toBe(false)
  expect(sameAccountPreferences({ lastSeenVersion: '0.4.0' }, { lastSeenVersion: '0.4.0' })).toBe(true)
  expect(sameAccountPreferences({ lastSeenVersion: '0.4.0' }, {})).toBe(false)
})

describe('needsThemeStep', () => {
  test('shows the step to a verified account that has not seen it', () => {
    expect(needsThemeStep({ emailVerified: true, verificationExempt: false, themeStepSeen: false })).toBe(
      true
    )
  })

  test('waits for the e-mail address to be verified', () => {
    expect(needsThemeStep({ emailVerified: false, verificationExempt: false, themeStepSeen: false })).toBe(
      false
    )
  })

  test('does not wait for the verification of an exempt address', () => {
    expect(needsThemeStep({ emailVerified: false, verificationExempt: true, themeStepSeen: false })).toBe(
      true
    )
  })

  test('shows it once to an exempt address too', () => {
    expect(needsThemeStep({ emailVerified: false, verificationExempt: true, themeStepSeen: true })).toBe(
      false
    )
  })

  test('shows it once', () => {
    expect(needsThemeStep({ emailVerified: true, verificationExempt: false, themeStepSeen: true })).toBe(
      false
    )
  })
})

describe('themeStepRedirect', () => {
  const fresh = { emailVerified: true, verificationExempt: false, themeStepSeen: false }
  const settled = { emailVerified: true, verificationExempt: false, themeStepSeen: true }

  test('sends a new verified account to the theme step from any signed-in page', () => {
    expect(themeStepRedirect(fresh, 'home')).toBe('welcome')
    expect(themeStepRedirect(fresh, 'settings')).toBe('welcome')
  })

  test('lets the theme step show', () => {
    expect(themeStepRedirect(fresh, 'welcome')).toBeNull()
  })

  test('sends an unverified but exempt account to the theme step', () => {
    const exempt = { emailVerified: false, verificationExempt: true, themeStepSeen: false }

    expect(themeStepRedirect(exempt, 'home')).toBe('welcome')
    expect(themeStepRedirect(exempt, 'welcome')).toBeNull()
  })

  test('sends an account that saw the step back to the notes', () => {
    expect(themeStepRedirect(settled, 'welcome')).toBe('home')
  })

  test('leaves the other pages alone once the step was seen or before verification', () => {
    expect(themeStepRedirect(settled, 'home')).toBeNull()
    expect(
      themeStepRedirect({ emailVerified: false, verificationExempt: false, themeStepSeen: false }, 'home')
    ).toBeNull()
    expect(
      themeStepRedirect({ emailVerified: false, verificationExempt: false, themeStepSeen: false }, 'welcome')
    ).toBe('home')
  })
})

describe('theme owner of the device', () => {
  test('is unknown on a device no account used since the setting exists', () => {
    expect(readThemeOwner(localStorage)).toBeNull()
  })

  test('round-trips the user whose theme the device shows', () => {
    writeThemeOwner(localStorage, 'u1')

    expect(readThemeOwner(localStorage)).toBe('u1')
    expect(localStorage.getItem(THEME_OWNER_KEY)).toBe('u1')
  })
})

describe('adoptsDeviceTheme', () => {
  const older = { id: 'u1', theme: null, themeStepSeen: true }

  test('lets an older account keep the theme of its own device', () => {
    expect(adoptsDeviceTheme(older, 'u1')).toBe(true)
  })

  test('lets an older account keep the theme of a device from before the setting', () => {
    expect(adoptsDeviceTheme(older, null)).toBe(true)
  })

  test('never takes the theme another user left on the device', () => {
    expect(adoptsDeviceTheme(older, 'someone-else')).toBe(false)
  })

  test('never applies to a new account, which starts with the default', () => {
    expect(adoptsDeviceTheme({ id: 'u1', theme: null, themeStepSeen: false }, null)).toBe(false)
    expect(adoptsDeviceTheme({ id: 'u1', theme: null, themeStepSeen: false }, 'u1')).toBe(false)
  })

  test('never applies to an account that has a theme', () => {
    expect(adoptsDeviceTheme({ id: 'u1', theme: 'nord', themeStepSeen: true }, 'u1')).toBe(false)
  })
})

describe('themeStepQuery', () => {
  test('keeps the page first asked for', () => {
    expect(themeStepQuery('/settings#shortcuts')).toEqual({ redirect: '/settings#shortcuts' })
  })

  test('adds nothing for the notes', () => {
    expect(themeStepQuery('/')).toEqual({})
  })
})

describe('first-launch assistant', () => {
  test('waits in the pending update with the other preferences', () => {
    writePendingAccountUpdate(localStorage, 'u1', { onboardingCompleted: true })

    expect(readPendingAccountUpdate(localStorage, 'u1')).toEqual({ onboardingCompleted: true })
    expect(hasAccountPreferences({ onboardingCompleted: true })).toBe(true)
    expect(sameAccountPreferences({ onboardingCompleted: true }, {})).toBe(false)
    expect(sameAccountPreferences({ onboardingCompleted: true }, { onboardingCompleted: true })).toBe(true)
  })

  test('is shown as completed ahead of the server, and never undone', () => {
    expect(applyAccountPreferences(user, { onboardingCompleted: true }).onboardingCompleted).toBe(true)
    expect(applyAccountPreferences({ ...user, onboardingCompleted: true }, {}).onboardingCompleted).toBe(true)
    expect(applyAccountPreferences(user, {}).onboardingCompleted).toBe(false)
  })

  test('opens once, after the theme step', () => {
    expect(needsOnboarding({ themeStepSeen: true, onboardingCompleted: false })).toBe(true)
    expect(needsOnboarding({ themeStepSeen: false, onboardingCompleted: false })).toBe(false)
    expect(needsOnboarding({ themeStepSeen: true, onboardingCompleted: true })).toBe(false)
  })

  test('never opens for a profile without the field (older server)', () => {
    const older = { themeStepSeen: true } as Pick<AuthUser, 'themeStepSeen' | 'onboardingCompleted'>

    expect(needsOnboarding(older)).toBe(false)
  })
})

describe('assistant settings', () => {
  const assistantSettings = { provider: 'mistral' as const, models: { mistral: 'small' } }

  test('wait on the device, without anything that is not theirs', () => {
    const extra = { ...assistantSettings, key: 'sk-secret' }
    writePendingAccountUpdate(localStorage, 'u1', { assistantSettings: extra })

    const pending = readPendingAccountUpdate(localStorage, 'u1')

    expect(pending).toEqual({ assistantSettings })
    expect(hasAccountPreferences(pending)).toBe(true)
  })

  test('are shown over those of the server, and kept when nothing waits', () => {
    const profile = { ...user, assistantSettings: { provider: 'groq' as const, models: {} } }

    expect(applyAccountPreferences(profile, { assistantSettings }).assistantSettings).toEqual(
      assistantSettings
    )
    expect(applyAccountPreferences(profile, {}).assistantSettings).toEqual(profile.assistantSettings)
  })

  test('are compared by value', () => {
    expect(sameAccountPreferences({ assistantSettings }, structuredClone({ assistantSettings }))).toBe(true)
    expect(sameAccountPreferences({ assistantSettings }, {})).toBe(false)
  })
})
