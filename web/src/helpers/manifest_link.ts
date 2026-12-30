import { manifestFileName, type Locale } from '@calepin/shared'

/**
 * Points the page's web app manifest at the one written in `locale`, so that
 * an installation shows the language of the app, not the browser's (issue
 * #25). Both manifests have the same `id`: an installed app stays the same
 * one. The page may have no manifest at all (desktop app, dev server).
 */
export function linkManifest(page: Document, locale: Locale): void {
  const link = page.querySelector('link[rel="manifest"]')
  const href = `/${manifestFileName(locale)}`
  // Set again, the same address would make the browser read it again.
  if (link && link.getAttribute('href') !== href) link.setAttribute('href', href)
}
