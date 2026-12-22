import type { Locale } from '@calepin/shared'
import { catalogEn } from './catalog_en'
import { catalogFr } from './catalog_fr'

/**
 * Template gallery (SPEC §8.6): ready-made templates shipped with the app,
 * read-only, one copy per interface language. "Add to my templates" copies
 * an entry into the user's synced templates, with its `key` as the
 * template's `catalog_key`. Bodies use the phase 6 syntax; they never name
 * a notebook (the note goes where the user is).
 *
 * `key`s are the same in every language and never change: copies made
 * earlier are recognised by them.
 */
export const catalogThemes = [
  'work',
  'dev',
  'agents',
  'personal',
  'learning',
  'writing',
  'life',
  'business',
] as const
export type CatalogTheme = (typeof catalogThemes)[number]

export interface CatalogTemplate {
  key: string
  theme: CatalogTheme
  title: string
  /** One sentence shown under the title in the gallery. */
  description: string
  body: string
}

export const templateCatalog: Record<Locale, readonly CatalogTemplate[]> = {
  en: catalogEn,
  fr: catalogFr,
}
