import { useI18n } from 'vue-i18n'
import {
  defaultLocale,
  formatDate,
  formatRelativeDate,
  isLocale,
  type DateStyle,
} from '@calepin/shared'

/**
 * Formats dates in the app's locale (never the browser's).
 */
export function useDateFormat() {
  const { locale } = useI18n()
  const appLocale = () => (isLocale(locale.value) ? locale.value : defaultLocale)
  return {
    format: (iso: string, style: DateStyle = 'date') => formatDate(iso, appLocale(), style),
    /** "3 min. ago", "yesterday"…, then the calendar date after a week. */
    relative: (iso: string, now: number) => formatRelativeDate(iso, appLocale(), now),
  }
}
