import { createI18n } from 'vue-i18n'
import { defaultLocale, isLocale, locales, type Locale } from '@calepin/shared'
import { messages } from '@/locales'
import { linkManifest } from '@/helpers/manifest_link'
import { localeFromAddress, readStoredLocale, writeStoredLocale } from '@/helpers/locale'

// Before the router reads the address (it loads this module first): the
// language chosen on the marketing site counts as a choice made here.
const arrival = localeFromAddress(window.location.href)
if (arrival) {
  if (arrival.locale) writeStoredLocale(() => localStorage, arrival.locale)
  window.history.replaceState(window.history.state, '', arrival.address)
}

const initialLocale = arrival?.locale ?? readStoredLocale(() => localStorage)
document.documentElement.lang = initialLocale
linkManifest(document, initialLocale)

export const i18n = createI18n({
  legacy: false,
  locale: initialLocale,
  fallbackLocale: defaultLocale,
  messages,
})

/**
 * Switches the interface language, the document's and its manifest's, and keeps it
 * for the next opening on this device.
 */
export function setLocale(locale: Locale): void {
  i18n.global.locale.value = locale
  document.documentElement.lang = locale
  linkManifest(document, locale)
  writeStoredLocale(() => localStorage, locale)
}

export { isLocale, locales }
