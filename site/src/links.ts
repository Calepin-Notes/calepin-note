/** The fields of the brand file the links are made of. */
type Brand = Record<'appDomain' | 'repository' | 'desktopDownloadName', string>

export type Locale = 'fr' | 'en'

/** Pages of the site, each in every locale. */
export type SitePage = 'home' | 'agents'

/** Address of a page on the site: French at the root, English under `/en/`. */
export function sitePath(locale: Locale, page: SitePage): string {
  const root = locale === 'fr' ? '/' : '/en/'
  return page === 'home' ? root : `${root}${page}/`
}

/**
 * Address to link a page from another one. Caddy sends a browser without
 * French from `/` to `/en/` (docker/Caddyfile): `?lang=fr` keeps a visitor who
 * is reading or choosing French on the French home page.
 */
export function visitPath(locale: Locale, page: SitePage): string {
  const path = sitePath(locale, page)
  return path === '/' ? '/?lang=fr' : path
}

export const legalPages = ['notice', 'privacy', 'terms'] as const
export type LegalPage = (typeof legalPages)[number]

/** Every outbound address of the site, computed from the brand file. */
export function siteLinks(brand: Brand) {
  const app = `https://${brand.appDomain}`
  const repository = `https://github.com/${brand.repository}`
  return {
    /** The web app. */
    app,
    /** Sign-up page of the web app. */
    signUp: `${app}/register`,
    /** Always the disk image of the latest release (the release job uploads it under this name). */
    download: `${repository}/releases/latest/download/${brand.desktopDownloadName}`,
    /** Every release, with its notes. */
    releases: `${repository}/releases`,
    repository,
    /** Legal pages are served by the app (web/src/legal). */
    legal: (page: LegalPage) => `${app}/legal/${page}`,
  }
}
