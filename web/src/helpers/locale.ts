import { defaultLocale, isLocale, localeQueryKey, type Locale } from '@calepin/shared'

/** Where the device keeps the last language shown. */
export const LOCALE_STORAGE_KEY = 'app.locale'

/**
 * The language the app opens in: the last one shown on this device (chosen
 * in a language menu, or the account's), else the default one. The
 * browser's languages are not looked at.
 */
export function readStoredLocale(storage: () => Storage): Locale {
  try {
    const stored = storage().getItem(LOCALE_STORAGE_KEY)
    return isLocale(stored) ? stored : defaultLocale
  } catch {
    // Storage blocked by the browser.
    return defaultLocale
  }
}

/** Keeps the language for the next opening; without storage it lasts as long as the page. */
export function writeStoredLocale(storage: () => Storage, locale: Locale): void {
  try {
    storage().setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // Storage blocked or full: nothing to tell the user.
  }
}

/**
 * The language asked for by the address (`?lang=fr`: a link of the French
 * marketing site) and the address without it, so that a reload does not undo
 * a later choice. `null` when the address says nothing about the language.
 */
export function localeFromAddress(address: string): { locale: Locale | null; address: string } | null {
  const url = new URL(address)
  const asked = url.searchParams.get(localeQueryKey)
  if (asked === null) return null
  url.searchParams.delete(localeQueryKey)
  return { locale: isLocale(asked) ? asked : null, address: url.href }
}
