/** The fields of the brand file the links are made of. */
type Brand = Record<'appDomain' | 'repository' | 'desktopDownloadName', string>

export type Locale = 'fr' | 'en'

/** Pages of the site, each in every locale. */
export type SitePage = 'home' | 'agents'

/** Address of a page on the site: English at the root, French under `/fr/`. */
export function sitePath(locale: Locale, page: SitePage): string {
  const root = locale === 'en' ? '/' : '/fr/'
  return page === 'home' ? root : `${root}${page}/`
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
