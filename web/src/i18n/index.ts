import { createI18n } from 'vue-i18n'
import { defaultLocale, isLocale, locales, type Locale } from '@calepin/shared'
import { messages } from '@/locales'
import { pickLocale } from '@/helpers/locale'

export const i18n = createI18n({
  legacy: false,
  locale: pickLocale(navigator.languages),
  fallbackLocale: defaultLocale,
  messages,
})

/**
 * Switches the interface language and the document language.
 */
export function setLocale(locale: Locale): void {
  i18n.global.locale.value = locale
  document.documentElement.lang = locale
}

export { isLocale, locales }
