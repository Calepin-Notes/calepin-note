import { computed, type ComputedRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { defaultLocale, isLocale, type Locale } from '@calepin/shared'

/** The interface language as a `Locale` (the default one for anything else). */
export function useAppLocale(): ComputedRef<Locale> {
  const { locale } = useI18n()
  return computed(() => (isLocale(locale.value) ? locale.value : defaultLocale))
}
