import { createI18n } from 'vue-i18n'
import { messages } from '@/locales'

/**
 * i18n instance for component tests (English).
 */
export function testI18n() {
  return createI18n({ legacy: false, locale: 'en', messages })
}
