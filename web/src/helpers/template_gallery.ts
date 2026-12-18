import { catalogThemes, type CatalogTemplate, type CatalogTheme } from '@/templates_catalog/catalog'
import { foldText } from './text_fold'

/** Entries of one theme, in catalogue order. */
export interface GalleryGroup {
  theme: CatalogTheme
  entries: CatalogTemplate[]
}

export interface GalleryFilter {
  /** Words to find, accents and case ignored; every word must match. */
  query: string
  /** Only this theme; `null`: every theme. */
  theme: CatalogTheme | null
  /** Translated name of a theme, searched like the title and description. */
  themeLabel: (theme: CatalogTheme) => string
}

/** Themes that have at least one entry, in the gallery order. */
export function galleryThemes(entries: readonly CatalogTemplate[]): CatalogTheme[] {
  return catalogThemes.filter((theme) => entries.some((entry) => entry.theme === theme))
}

/**
 * Whether every word of `query` (accents and case ignored) is in the
 * entry's title, description or translated theme name; an empty query
 * matches every entry.
 */
export function galleryEntryMatches(
  entry: CatalogTemplate,
  query: string,
  themeLabel: (theme: CatalogTheme) => string
): boolean {
  const words = foldText(query).split(/\s+/).filter(Boolean)
  const text = foldText(`${entry.title} ${entry.description} ${themeLabel(entry.theme)}`)
  return words.every((word) => text.includes(word))
}

/**
 * Gallery entries kept by the theme and the search, grouped by theme in
 * the gallery order; themes left without entries are dropped.
 */
export function filterGallery(entries: readonly CatalogTemplate[], filter: GalleryFilter): GalleryGroup[] {
  const kept = entries.filter(
    (entry) =>
      (filter.theme === null || entry.theme === filter.theme) &&
      galleryEntryMatches(entry, filter.query, filter.themeLabel)
  )
  return catalogThemes
    .map((theme) => ({ theme, entries: kept.filter((entry) => entry.theme === theme) }))
    .filter((group) => group.entries.length > 0)
}
