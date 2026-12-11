import { computed, effectScope, watch, type ComputedRef, type EffectScope, type Ref } from 'vue'
import type { ThemeFamily, ThemeName } from '@calepin/shared/brand'
import {
  browserThemeColor,
  darkSchemeQuery,
  effectiveTheme,
  nextThemeFamily,
  oppositeAppearance,
  parseThemeFamily,
  parseThemePreference,
  themeFamilyStorageKey,
  themeStorageKey,
  type ThemePreference,
} from '@/helpers/theme'
import { useMediaQuery } from './useMediaQuery'
import { useStoredRef } from './useStoredRef'

/**
 * Theme of the app (SPEC §8.9, §8 bis): a color theme (Calepin or an
 * optional family) shown light or dark. Light or dark is a choice of this
 * device; following the system, the theme changes live with it. The color
 * theme belongs to the account: the auth store records the changes made
 * here and brings back the account's choice at sign-in. The theme shown
 * goes on `<html data-theme>`, where the brand variables are
 * redefined, and tints the browser chrome (`<meta name="theme-color">`).
 *
 * One state for the whole app, created on first use (main.ts, before the
 * mount, so that the first paint has the right colors).
 */
export interface ThemeState {
  preference: Ref<ThemePreference>
  /** The color theme, shown light or dark. */
  family: Ref<ThemeFamily>
  /** The theme shown now. */
  theme: ComputedRef<ThemeName>
  setPreference: (preference: ThemePreference) => void
  setFamily: (family: ThemeFamily) => void
  /** Forces the appearance that is not shown (command palette). */
  toggle: () => void
  /** Switches to the next color theme, in the picker's order (command palette). */
  toggleFamily: () => void
}

let scope: EffectScope | null = null
let state: ThemeState | null = null

/** Side effect of the state: the page and the browser chrome show the theme. */
function applyTheme(theme: ThemeName, preference: ThemePreference, family: ThemeFamily): void {
  document.documentElement.dataset.theme = theme
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = browserThemeColor(preference, family, meta.getAttribute('media'))
  }
}

function createState(): ThemeState {
  const preference = useStoredRef(themeStorageKey, parseThemePreference)
  const family = useStoredRef(themeFamilyStorageKey, parseThemeFamily)
  const systemDark = useMediaQuery(darkSchemeQuery)
  const theme = computed(() => effectiveTheme(preference.value, family.value, systemDark.value))
  watch([theme, preference, family], ([shown, chosen, colors]) => applyTheme(shown, chosen, colors), {
    immediate: true,
  })
  return {
    preference,
    family,
    theme,
    setPreference: (next) => {
      preference.value = next
    },
    setFamily: (next) => {
      family.value = next
    },
    toggle: () => {
      preference.value = oppositeAppearance(theme.value)
    },
    toggleFamily: () => {
      family.value = nextThemeFamily(family.value)
    },
  }
}

export function useTheme(): ThemeState {
  if (state) return state
  scope = effectScope(true)
  state = scope.run(createState) ?? null
  if (!state) throw new Error('Theme state could not be created')
  return state
}

/** Drops the state and its listeners (tests). */
export function resetTheme(): void {
  scope?.stop()
  scope = null
  state = null
}
