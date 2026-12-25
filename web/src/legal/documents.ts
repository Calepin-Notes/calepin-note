import { brand } from '@calepin/shared/brand'
import { defaultLocale, isLocale, locales, type Locale } from '@calepin/shared'

/**
 * Legal pages of SPEC §9 (terms, privacy policy, legal notice): one
 * Markdown file per page and per language in `web/src/legal/<locale>/`.
 * Each file is its own chunk, loaded when the page is opened (and
 * precached by the service worker like every chunk). The product's name,
 * domain and contact address are never written in the files: `{{name}}`,
 * `{{domain}}` and `{{contact}}` are filled from `shared/src/brand.ts` at render time.
 */
export const legalPages = ['terms', 'privacy', 'notice'] as const
export type LegalPage = (typeof legalPages)[number]

export function isLegalPage(value: unknown): value is LegalPage {
  return (legalPages as readonly unknown[]).includes(value)
}

/** Path of a legal page in the app (`/legal/<page>`). */
export function legalPath(page: LegalPage): string {
  return `/legal/${page}`
}

const placeholders: Record<string, string> = {
  name: brand.name,
  domain: brand.appDomain,
  contact: brand.contactEmail,
}

/** Replaces the known `{{placeholder}}` names; unknown ones stay as written. */
export function fillPlaceholders(source: string): string {
  return source.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => placeholders[key] ?? match)
}

/** Loader of a Markdown file, by path relative to this module (`./fr/terms.md`). */
export type LegalLoaders = Record<string, () => Promise<string>>

const bundledLoaders = import.meta.glob<string>('./*/*.md', { query: '?raw', import: 'default' })

export function documentKey(page: LegalPage, locale: Locale): string {
  return `./${locale}/${page}.md`
}

export interface LegalDocument {
  /** Markdown with the placeholders filled. */
  source: string
  /** Language the text is written in (the other one when the asked one is missing). */
  locale: Locale
}

/**
 * The page in the asked language, else in the other one; `null` when no
 * language has it (an unknown page).
 */
export async function loadLegalDocument(
  page: string,
  locale: string,
  loaders: LegalLoaders = bundledLoaders
): Promise<LegalDocument | null> {
  if (!isLegalPage(page)) return null
  const wanted = isLocale(locale) ? locale : defaultLocale
  const order = [wanted, ...locales.filter((other) => other !== wanted)]
  const found = order.find((candidate) => loaders[documentKey(page, candidate)])
  if (!found) return null
  const load = loaders[documentKey(page, found)]
  if (!load) return null
  return { source: fillPlaceholders(await load()), locale: found }
}
