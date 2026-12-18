import type { Template } from '@calepin/shared'
import type { CatalogTemplate, CatalogTheme } from '@/templates_catalog/catalog'
import { fuzzyFilter } from './fuzzy'
import { galleryEntryMatches, galleryThemes } from './template_gallery'

/** A choice of the template picker: the blank note, a user template or a gallery entry. */
export type TemplateChoice =
  | { kind: 'blank'; id: string; title: string }
  | { kind: 'template'; id: string; title: string; template: Template }
  | { kind: 'catalog'; id: string; title: string; entry: CatalogTemplate }

/** Choices shown under one heading: the user's templates (`theme: null`) or one gallery theme. */
export interface TemplateChoiceGroup {
  id: string
  theme: CatalogTheme | null
  choices: TemplateChoice[]
}

export interface TemplateChoiceInput {
  blankTitle: string | null
  templates: readonly Template[]
  /** Gallery entries offered; empty when the gallery is hidden. */
  gallery: readonly CatalogTemplate[]
  query: string
  /** Translated name of a theme, searched with the gallery's descriptions. */
  themeLabel: (theme: CatalogTheme) => string
}

function catalogChoice(entry: CatalogTemplate): TemplateChoice {
  return { kind: 'catalog', id: `catalog:${entry.key}`, title: entry.title, entry }
}

/**
 * Gallery choices of one theme: the fuzzy matches on the title, best first,
 * then the entries whose description or theme name holds every word of the
 * query (the search of the settings gallery).
 */
function galleryMatches(input: TemplateChoiceInput, entries: readonly CatalogTemplate[]): TemplateChoice[] {
  const byTitle = fuzzyFilter(entries, input.query, (entry) => entry.title)
  const byWords = entries.filter(
    (entry) => !byTitle.includes(entry) && galleryEntryMatches(entry, input.query, input.themeLabel)
  )
  return [...byTitle, ...byWords].map(catalogChoice)
}

/**
 * Choices of the picker matching `query` (fuzzy on the title; gallery
 * entries also by the words of their description or theme name), grouped:
 * the blank note and the user's templates first, then the gallery by theme.
 * Within a group the best matches come first; `flat` is the display order,
 * the one the arrow keys follow.
 */
export function templateChoices(input: TemplateChoiceInput): {
  groups: TemplateChoiceGroup[]
  flat: TemplateChoice[]
} {
  const own: TemplateChoice[] = [
    ...(input.blankTitle === null ? [] : [{ kind: 'blank' as const, id: 'blank', title: input.blankTitle }]),
    ...input.templates.map((template) => ({
      kind: 'template' as const,
      id: template.id,
      title: template.title,
      template,
    })),
  ]
  const groups: TemplateChoiceGroup[] = [
    { id: 'own', theme: null, choices: fuzzyFilter(own, input.query, (choice) => choice.title) },
    ...galleryThemes(input.gallery).map((theme) => ({
      id: `gallery-${theme}`,
      theme,
      choices: galleryMatches(
        input,
        input.gallery.filter((entry) => entry.theme === theme)
      ),
    })),
  ].filter((group) => group.choices.length > 0)
  return { groups, flat: groups.flatMap((group) => group.choices) }
}
