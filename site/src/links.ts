import { defaultLocale, localeQueryKey } from '@calepin/shared'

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

/**
 * Every outbound address of the site, computed from the brand file. The app
 * opens in the language of the page: French is told in the address, the
 * default language is not (it would undo a choice made in the app).
 */
export function siteLinks(brand: Brand, locale: Locale) {
  const language = locale === defaultLocale ? '' : `?${localeQueryKey}=${locale}`
  const app = (path: string) => `https://${brand.appDomain}${path}${language}`
  const repository = `https://github.com/${brand.repository}`
  return {
    /** The web app: the notes, or the sign-in page. */
    app: app('/'),
    /** Sign-up page of the web app. */
    signUp: app('/register'),
    /** Always the disk image of the latest release (the release job uploads it under this name). */
    download: `${repository}/releases/latest/download/${brand.desktopDownloadName}`,
    /** Every release, with its notes. */
    releases: `${repository}/releases`,
    repository,
    /** Legal pages are served by the app (web/src/legal). */
    legal: (page: LegalPage) => app(`/legal/${page}`),
  }
}
