import {
  computed,
  effectScope,
  onScopeDispose,
  ref,
  watch,
  type ComputedRef,
  type EffectScope,
  type Ref,
} from 'vue'
import type { ThemeName } from '@calepin/shared/brand'
import {
  browserThemeColor,
  darkSchemeQuery,
  effectiveTheme,
  oppositeTheme,
  parseThemePreference,
  themeStorageKey,
  type ThemePreference,
} from '@/helpers/theme'
import { useStoredRef } from './useStoredRef'

/**
 * Light or dark theme of the app (SPEC §8.9). The preference is kept on
 * this device; following the system, the theme changes live with it. The
 * theme shown goes on `<html data-theme>`, where the brand variables are
 * redefined, and tints the browser chrome (`<meta name="theme-color">`).
 *
 * One state for the whole app, created on first use (main.ts, before the
 * mount, so that the first paint has the right colors).
 */
export interface ThemeState {
  preference: Ref<ThemePreference>
  /** The theme shown now. */
  theme: ComputedRef<ThemeName>
  setPreference: (preference: ThemePreference) => void
  /** Forces the theme that is not shown (command palette). */
  toggle: () => void
}

let scope: EffectScope | null = null
let state: ThemeState | null = null

/** Side effect of the state: the page and the browser chrome show the theme. */
function applyTheme(theme: ThemeName, preference: ThemePreference): void {
  document.documentElement.dataset.theme = theme
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = browserThemeColor(preference, meta.getAttribute('media'))
  }
}

/** Whether the system prefers a dark scheme, kept up to date. */
function useSystemDark(): Ref<boolean> {
  const media = typeof window.matchMedia === 'function' ? window.matchMedia(darkSchemeQuery) : null
  const dark = ref(media?.matches ?? false)
  const onChange = (event: MediaQueryListEvent) => {
    dark.value = event.matches
  }
  media?.addEventListener('change', onChange)
  onScopeDispose(() => media?.removeEventListener('change', onChange))
  return dark
}

function createState(): ThemeState {
  const preference = useStoredRef(themeStorageKey, parseThemePreference)
  const systemDark = useSystemDark()
  const theme = computed(() => effectiveTheme(preference.value, systemDark.value))
  watch([theme, preference], ([shown, chosen]) => applyTheme(shown, chosen), { immediate: true })
  return {
    preference,
    theme,
    setPreference: (next) => {
      preference.value = next
    },
    toggle: () => {
      preference.value = oppositeTheme(theme.value)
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
