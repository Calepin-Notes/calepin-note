import { brand } from '@calepin/shared/brand'
import type { Locale } from '@calepin/shared'

/** Address of the marketing site (site/) in a language: English at the root, French under `/fr/`. */
export function siteHref(locale: Locale): string {
  return `https://${brand.domain}${locale === 'fr' ? '/fr/' : '/'}`
}
