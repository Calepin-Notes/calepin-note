import { defaultLocale, isLocale, type Locale } from '@calepin/shared'

/**
 * Picks the first supported locale from the browser's preferred languages
 * (`fr-FR` → `fr`), or the default locale.
 */
export function pickLocale(preferred: readonly string[]): Locale {
  const match = preferred
    .map((language) => language.toLowerCase().split('-')[0])
    .find((language) => isLocale(language))
  return isLocale(match) ? match : defaultLocale
}
