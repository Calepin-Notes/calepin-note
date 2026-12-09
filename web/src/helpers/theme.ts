import { themeColors, type ThemeName } from '@calepin/shared/brand'

/**
 * Theme preference of this device (SPEC §8.9): follow the system (default)
 * or force light or dark. Kept per device, not per user: it is about the
 * screen and the room, like the system setting it follows.
 */
export const themePreferences = ['system', 'light', 'dark'] as const
export type ThemePreference = (typeof themePreferences)[number]

export const themeStorageKey = 'appearance.theme'

/** Media query telling whether the system prefers a dark scheme. */
export const darkSchemeQuery = '(prefers-color-scheme: dark)'

/** Stored preference (JSON), falling back to `system`. */
export function parseThemePreference(raw: string | null): ThemePreference {
  let value: unknown = null
  try {
    value = JSON.parse(raw ?? 'null')
  } catch {
    value = null
  }
  return themePreferences.find((preference) => preference === value) ?? 'system'
}

/** The theme shown for a preference, given the system's scheme. */
export function effectiveTheme(preference: ThemePreference, systemPrefersDark: boolean): ThemeName {
  if (preference !== 'system') return preference
  return systemPrefersDark ? 'dark' : 'light'
}

/** The forced theme that switches away from the one shown. */
export function oppositeTheme(shown: ThemeName): ThemeName {
  return shown === 'dark' ? 'light' : 'dark'
}

/**
 * Content of a `<meta name="theme-color">` tag. index.html has one per
 * system scheme (`media`); following the system, each keeps its scheme's
 * color; a forced theme gives both its own color.
 */
export function browserThemeColor(preference: ThemePreference, media: string | null): string {
  if (preference !== 'system') return themeColors[preference].theme
  return media?.includes('dark') ? themeColors.dark.theme : themeColors.light.theme
}
