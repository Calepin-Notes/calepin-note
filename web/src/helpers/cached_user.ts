import { freePlan, isAppVersion, isLocale, isThemeFamily, plans, type AuthUser } from '@calepin/shared'
import { parseAttachmentLimits } from './attachment_limits'
import { parseAccountAssistantSettings } from './assistant_settings'

/**
 * The signed-in profile is cached so the app opens offline (SPEC §2: the
 * app works without the server). Only non-sensitive profile fields.
 */
export const CACHED_USER_KEY = 'auth.user'

function isAuthUser(value: unknown): value is AuthUser {
  if (typeof value !== 'object' || value === null) return false
  const user = value as Record<string, unknown>
  return (
    typeof user.id === 'string' &&
    typeof user.email === 'string' &&
    typeof user.emailVerified === 'boolean' &&
    isLocale(user.locale) &&
    // Any name: a plan this version does not know yet must not sign the user out.
    typeof user.plan === 'string' &&
    typeof user.createdAt === 'string'
  )
}

/**
 * A profile cached before the account had a color theme lacks the two
 * theme fields: it is an existing account, which keeps the device's theme
 * and never sees the theme step.
 */
function withThemeFields(user: AuthUser): AuthUser {
  const raw = user as unknown as Record<string, unknown>
  const { attachmentLimits: cachedLimits, ...profile } = user
  const attachmentLimits = parseAttachmentLimits(cachedLimits)
  return {
    ...profile,
    ...(attachmentLimits ? { attachmentLimits } : {}),
    plan: plans.find((plan) => plan === raw.plan) ?? freePlan,
    theme: isThemeFamily(raw.theme) ? raw.theme : null,
    themeStepSeen: typeof raw.themeStepSeen === 'boolean' ? raw.themeStepSeen : true,
    verificationExempt: raw.verificationExempt === true,
    // Cached before the first-launch assistant existed: an existing account.
    onboardingCompleted: typeof raw.onboardingCompleted === 'boolean' ? raw.onboardingCompleted : true,
    // Cached before the news of each version existed: none seen yet.
    lastSeenVersion: isAppVersion(raw.lastSeenVersion) ? raw.lastSeenVersion : null,
    // Cached before two-factor authentication existed: off until the server says otherwise.
    twoFactorEnabled: raw.twoFactorEnabled === true,
    // Cached before the switch existed: on, as for every account (SPEC §8.7).
    mcpEnabled: raw.mcpEnabled !== false,
    ...(raw.assistantSettings
      ? { assistantSettings: parseAccountAssistantSettings(raw.assistantSettings) }
      : {}),
  }
}

export function readCachedUser(storage: Storage): AuthUser | null {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(CACHED_USER_KEY) ?? 'null')
    return isAuthUser(parsed) ? withThemeFields(parsed) : null
  } catch {
    return null
  }
}

/**
 * A `storage` event (another tab) changed the cached profile away from
 * `currentUserId`: that tab signed out, or signed in as another account.
 * `key` null means the whole storage was cleared.
 */
export function isSessionChangeElsewhere(
  currentUserId: string | null,
  event: { key: string | null; newValue: string | null }
): boolean {
  if (currentUserId === null || (event.key !== null && event.key !== CACHED_USER_KEY)) return false
  if (event.key === null || event.newValue === null) return true
  try {
    const parsed: unknown = JSON.parse(event.newValue)
    return !isAuthUser(parsed) || parsed.id !== currentUserId
  } catch {
    return true
  }
}

export function writeCachedUser(storage: Storage, user: AuthUser | null): void {
  if (user) {
    storage.setItem(CACHED_USER_KEY, JSON.stringify(user))
  } else {
    storage.removeItem(CACHED_USER_KEY)
  }
}

/**
 * A logout made offline cannot close the server session: it is remembered
 * and sent again at the next start, and until then the user stays signed out.
 */
export const PENDING_LOGOUT_KEY = 'auth.pendingLogout'

export function hasPendingLogout(storage: Storage): boolean {
  return storage.getItem(PENDING_LOGOUT_KEY) !== null
}

export function setPendingLogout(storage: Storage, pending: boolean): void {
  if (pending) {
    storage.setItem(PENDING_LOGOUT_KEY, '1')
  } else {
    storage.removeItem(PENDING_LOGOUT_KEY)
  }
}
