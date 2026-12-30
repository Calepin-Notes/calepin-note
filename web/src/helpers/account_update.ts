import {
  isAppVersion,
  isLocale,
  isThemeFamily,
  latestAppVersion,
  type AuthUser,
  type UpdateAccountInput,
  mergeAssistantSettings,
} from '@calepin/shared'
import { parseAccountAssistantSettings, sameAccountSettings } from './assistant_settings'

/**
 * Account preferences changed on this device and not yet recorded on the
 * server (SPEC §8.9: the color theme belongs to the account). Each user of
 * the browser has their own slot: they are applied over the profile the
 * server answers and sent again until the server takes them, whoever
 * signed in meanwhile.
 */
export const PENDING_ACCOUNT_UPDATE_PREFIX = 'account.pendingUpdate.'

export function pendingAccountUpdateKey(userId: string): string {
  return `${PENDING_ACCOUNT_UPDATE_PREFIX}${userId}`
}

/**
 * The user whose color theme the device shows (`appearance.palette`). An
 * account that never chose a theme only takes the device's when the device
 * was theirs, never the one another user left behind.
 */
export const THEME_OWNER_KEY = 'appearance.paletteOwner'

export function readThemeOwner(storage: Storage): string | null {
  return storage.getItem(THEME_OWNER_KEY)
}

export function writeThemeOwner(storage: Storage, userId: string): void {
  storage.setItem(THEME_OWNER_KEY, userId)
}

/**
 * Whether an account without a theme takes the one of this device: only an
 * account that is past the theme step (older than the setting, which keeps
 * the theme of its devices), on a device that showed its theme last or
 * that no account has used since the setting exists.
 */
export function adoptsDeviceTheme(
  user: Pick<AuthUser, 'id' | 'theme' | 'themeStepSeen'>,
  themeOwner: string | null
): boolean {
  return user.theme === null && user.themeStepSeen && (themeOwner === null || themeOwner === user.id)
}

/** The preferences a device records on its own; the time zone is sent at once. */
export type AccountPreferences = Pick<
  UpdateAccountInput,
  'theme' | 'locale' | 'themeStepSeen' | 'onboardingCompleted' | 'lastSeenVersion' | 'assistantSettings'
>

function parsePreferences(value: unknown): AccountPreferences {
  if (typeof value !== 'object' || value === null) return {}
  const raw = value as Record<string, unknown>
  const preferences: AccountPreferences = {}
  if (isThemeFamily(raw.theme)) preferences.theme = raw.theme
  if (isLocale(raw.locale)) preferences.locale = raw.locale
  if (raw.themeStepSeen === true) preferences.themeStepSeen = true
  if (raw.onboardingCompleted === true) preferences.onboardingCompleted = true
  if (isAppVersion(raw.lastSeenVersion)) preferences.lastSeenVersion = raw.lastSeenVersion
  const assistantSettings = parseAccountAssistantSettings(raw.assistantSettings)
  if (assistantSettings) preferences.assistantSettings = assistantSettings
  return preferences
}

export function hasAccountPreferences(preferences: AccountPreferences): boolean {
  return (
    preferences.theme !== undefined ||
    preferences.locale !== undefined ||
    preferences.themeStepSeen === true ||
    preferences.onboardingCompleted === true ||
    preferences.lastSeenVersion !== undefined ||
    preferences.assistantSettings !== undefined
  )
}

/** The preferences of `userId` waiting to be recorded (empty when none). */
export function readPendingAccountUpdate(storage: Storage, userId: string): AccountPreferences {
  try {
    return parsePreferences(JSON.parse(storage.getItem(pendingAccountUpdateKey(userId)) ?? 'null'))
  } catch {
    return {}
  }
}

/** Replaces what waits to be recorded for `userId`; empty preferences clear it. */
export function writePendingAccountUpdate(
  storage: Storage,
  userId: string,
  preferences: AccountPreferences
): void {
  if (hasAccountPreferences(preferences)) {
    storage.setItem(pendingAccountUpdateKey(userId), JSON.stringify(preferences))
  } else {
    storage.removeItem(pendingAccountUpdateKey(userId))
  }
}

/** The profile as it will be once the server has recorded the preferences. */
export function applyAccountPreferences(user: AuthUser, preferences: AccountPreferences): AuthUser {
  return {
    ...user,
    theme: preferences.theme ?? user.theme,
    locale: preferences.locale ?? user.locale,
    themeStepSeen: user.themeStepSeen || preferences.themeStepSeen === true,
    // Only ever set: a profile without the field (an older server) keeps none.
    ...(preferences.onboardingCompleted === true ? { onboardingCompleted: true } : {}),
    ...(preferences.assistantSettings
      ? { assistantSettings: mergeAssistantSettings(user.assistantSettings, preferences.assistantSettings) }
      : {}),
    // Never goes back, like on the server.
    lastSeenVersion: latestAppVersion(user.lastSeenVersion ?? null, preferences.lastSeenVersion ?? null),
  }
}

export function sameAccountPreferences(left: AccountPreferences, right: AccountPreferences): boolean {
  return (
    left.theme === right.theme &&
    left.locale === right.locale &&
    (left.themeStepSeen === true) === (right.themeStepSeen === true) &&
    (left.onboardingCompleted === true) === (right.onboardingCompleted === true) &&
    left.lastSeenVersion === right.lastSeenVersion &&
    sameAccountSettings(left.assistantSettings, right.assistantSettings)
  )
}

type ThemeStepUser = Pick<AuthUser, 'emailVerified' | 'verificationExempt' | 'themeStepSeen'>

/**
 * Whether the theme step of the first entry is still to show (SPEC §8.9):
 * once per account, after the e-mail address is verified, or at once for
 * an address the operator exempts from verification.
 */
export function needsThemeStep(user: ThemeStepUser): boolean {
  return (user.emailVerified || user.verificationExempt) && !user.themeStepSeen
}

/**
 * Where a signed-in route must go instead, for the theme step: to the step
 * while it is still to show, away from it afterwards; `null` to stay.
 */
export function themeStepRedirect(user: ThemeStepUser, routeName: unknown): 'welcome' | 'home' | null {
  const stepToShow = needsThemeStep(user)
  if (stepToShow && routeName !== 'welcome') return 'welcome'
  if (!stepToShow && routeName === 'welcome') return 'home'
  return null
}

/** Query of the theme step keeping the page first asked for (none for the notes). */
export function themeStepQuery(fullPath: string): { redirect?: string } {
  return fullPath === '/' ? {} : { redirect: fullPath }
}

/**
 * Whether the first-launch assistant (SPEC §8.9) opens by itself: once per
 * account, after the theme step. A profile without the field (cached by an
 * older version, answered by an older server) is an existing account, which
 * never sees it.
 */
export function needsOnboarding(user: Pick<AuthUser, 'themeStepSeen' | 'onboardingCompleted'>): boolean {
  return user.themeStepSeen && user.onboardingCompleted === false
}
