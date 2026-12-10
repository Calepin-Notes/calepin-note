import { isThemeFamily, type AuthUser, type UpdateAccountInput } from '@calepin/shared'

/**
 * Account preferences changed on this device and not yet recorded on the
 * server (SPEC §8.9: the color theme belongs to the account). They are kept
 * with the user they belong to, applied over the profile the server
 * answers, and sent again until the server takes them: a choice made
 * offline is never lost nor overwritten by an older answer.
 */
export const PENDING_ACCOUNT_UPDATE_KEY = 'account.pendingUpdate'

/** The preferences a device records on its own; the time zone is sent at once. */
export type AccountPreferences = Pick<UpdateAccountInput, 'theme' | 'themeStepSeen'>

function parsePreferences(value: unknown): AccountPreferences {
  if (typeof value !== 'object' || value === null) return {}
  const raw = value as Record<string, unknown>
  const preferences: AccountPreferences = {}
  if (isThemeFamily(raw.theme)) preferences.theme = raw.theme
  if (raw.themeStepSeen === true) preferences.themeStepSeen = true
  return preferences
}

export function hasAccountPreferences(preferences: AccountPreferences): boolean {
  return preferences.theme !== undefined || preferences.themeStepSeen === true
}

/** The preferences of `userId` waiting to be recorded (empty when none). */
export function readPendingAccountUpdate(storage: Storage, userId: string): AccountPreferences {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PENDING_ACCOUNT_UPDATE_KEY) ?? 'null')
    if (typeof parsed !== 'object' || parsed === null) return {}
    const stored = parsed as { userId?: unknown; input?: unknown }
    return stored.userId === userId ? parsePreferences(stored.input) : {}
  } catch {
    return {}
  }
}

/** Replaces what waits to be recorded; empty preferences clear it. */
export function writePendingAccountUpdate(
  storage: Storage,
  userId: string,
  preferences: AccountPreferences
): void {
  if (hasAccountPreferences(preferences)) {
    storage.setItem(PENDING_ACCOUNT_UPDATE_KEY, JSON.stringify({ userId, input: preferences }))
  } else {
    storage.removeItem(PENDING_ACCOUNT_UPDATE_KEY)
  }
}

/** The profile as it will be once the server has recorded the preferences. */
export function applyAccountPreferences(user: AuthUser, preferences: AccountPreferences): AuthUser {
  return {
    ...user,
    theme: preferences.theme ?? user.theme,
    themeStepSeen: user.themeStepSeen || preferences.themeStepSeen === true,
  }
}

export function sameAccountPreferences(left: AccountPreferences, right: AccountPreferences): boolean {
  return left.theme === right.theme && (left.themeStepSeen === true) === (right.themeStepSeen === true)
}

/**
 * Whether the theme step of the first entry is still to show (SPEC §8.9):
 * once per account, after the e-mail address is verified.
 */
export function needsThemeStep(user: Pick<AuthUser, 'emailVerified' | 'themeStepSeen'>): boolean {
  return user.emailVerified && !user.themeStepSeen
}

/**
 * Where a signed-in route must go instead, for the theme step: to the step
 * while it is still to show, away from it afterwards; `null` to stay.
 */
export function themeStepRedirect(
  user: Pick<AuthUser, 'emailVerified' | 'themeStepSeen'>,
  routeName: unknown
): 'welcome' | 'home' | null {
  const stepToShow = needsThemeStep(user)
  if (stepToShow && routeName !== 'welcome') return 'welcome'
  if (!stepToShow && routeName === 'welcome') return 'home'
  return null
}
