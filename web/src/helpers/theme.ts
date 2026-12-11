import {
  defaultThemeFamily,
  isDarkTheme,
  themeColors,
  themeFamilies,
  themeOf,
  type ThemeAppearance,
  type ThemeFamily,
  type ThemeName,
} from '@calepin/shared/brand'

/**
 * Appearance preference of this device (SPEC §8.9): follow the system
 * (default) or force light or dark. Kept per device, not per user: it is
 * about the screen and the room, like the system setting it follows.
 */
export const themePreferences = ['system', 'light', 'dark'] as const
export type ThemePreference = (typeof themePreferences)[number]

export const themeStorageKey = 'appearance.theme'

/**
 * Color theme (SPEC §8.9, §8 bis): Calepin, the reference identity
 * (default), or one of the optional families; each comes in light and
 * dark. The choice belongs to the account (`AuthUser.theme`); this copy
 * gives the first paint its colors and keeps the choice offline.
 */
export const themeFamilyStorageKey = 'appearance.palette'

/** Media query telling whether the system prefers a dark scheme. */
export const darkSchemeQuery = '(prefers-color-scheme: dark)'

/** A stored JSON value among allowed ones, or the fallback. */
function parseStored<T extends string>(raw: string | null, allowed: readonly T[], fallback: T): T {
  let value: unknown = null
  try {
    value = JSON.parse(raw ?? 'null')
  } catch {
    value = null
  }
  return allowed.find((candidate) => candidate === value) ?? fallback
}

/** Stored preference (JSON), falling back to `system`. */
export function parseThemePreference(raw: string | null): ThemePreference {
  return parseStored(raw, themePreferences, 'system')
}

/** Stored color theme (JSON), falling back to Calepin. */
export function parseThemeFamily(raw: string | null): ThemeFamily {
  return parseStored(raw, themeFamilies, defaultThemeFamily)
}

/** The family after this one, back to the first after the last (command palette). */
export function nextThemeFamily(family: ThemeFamily): ThemeFamily {
  const next = themeFamilies[(themeFamilies.indexOf(family) + 1) % themeFamilies.length]
  return next ?? defaultThemeFamily
}

/**
 * The family to record on the account, or `null` when there is nothing to
 * record: the account already has the device's family, or it has none and
 * the device shows the default (nothing was ever chosen).
 */
export function themeFamilyToRecord(
  accountFamily: ThemeFamily | null,
  deviceFamily: ThemeFamily
): ThemeFamily | null {
  return deviceFamily === (accountFamily ?? defaultThemeFamily) ? null : deviceFamily
}

/** Light or dark, for a preference and the system's scheme. */
function chosenAppearance(preference: ThemePreference, systemPrefersDark: boolean): ThemeAppearance {
  if (preference !== 'system') return preference
  return systemPrefersDark ? 'dark' : 'light'
}

/** The theme shown for a preference and a color theme, given the system's scheme. */
export function effectiveTheme(
  preference: ThemePreference,
  family: ThemeFamily,
  systemPrefersDark: boolean
): ThemeName {
  return themeOf(family, chosenAppearance(preference, systemPrefersDark))
}

/** The forced appearance that switches away from the theme shown. */
export function oppositeAppearance(shown: ThemeName): ThemeAppearance {
  return isDarkTheme(shown) ? 'light' : 'dark'
}

/**
 * Content of a `<meta name="theme-color">` tag. index.html has one per
 * system scheme (`media`); following the system, each keeps its scheme's
 * color in the chosen color theme; a forced appearance gives both its own
 * color.
 */
export function browserThemeColor(
  preference: ThemePreference,
  family: ThemeFamily,
  media: string | null
): string {
  const systemDark = Boolean(media?.includes('dark'))
  return themeColors[effectiveTheme(preference, family, systemDark)].theme
}
