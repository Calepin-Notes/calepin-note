import { useI18n } from 'vue-i18n'
import { defaultLocale, formatDate, isLocale, type DateStyle } from '@calepin/shared'

/**
 * Formats dates in the app's locale (never the browser's).
 */
export function useDateFormat() {
  const { locale } = useI18n()
  return {
    format: (iso: string, style: DateStyle = 'date') =>
      formatDate(iso, isLocale(locale.value) ? locale.value : defaultLocale, style),
  }
}
