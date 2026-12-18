import { expect, test } from 'vitest'
import type { CatalogTemplate } from '@/templates_catalog/catalog'
import { filterGallery, galleryEntryMatches, galleryThemes } from './template_gallery'

const entry = (
  key: string,
  theme: CatalogTemplate['theme'],
  title: string,
  description = ''
): CatalogTemplate => ({
  key,
  theme,
  title,
  description,
  body: '',
})

const entries = [
  entry('bug', 'dev', 'Rapport de bug', 'Étapes pour reproduire'),
  entry('meeting', 'work', 'Réunion', 'Ordre du jour et décisions'),
  entry('reading', 'learning', 'Note de lecture', 'Citations'),
  entry('plan', 'dev', 'Plan', 'Phases'),
]
const labels: Record<string, string> = { dev: 'Développement', work: 'Travail', learning: 'Études' }
const themeLabel = (theme: string) => labels[theme] ?? theme
const keys = (groups: ReturnType<typeof filterGallery>) =>
  groups.map((group) => [group.theme, group.entries.map((item) => item.key)])

test('groups every entry by theme, in the gallery order', () => {
  expect(keys(filterGallery(entries, { query: '', theme: null, themeLabel }))).toEqual([
    ['work', ['meeting']],
    ['dev', ['bug', 'plan']],
    ['learning', ['reading']],
  ])
})

test('keeps only the chosen theme', () => {
  expect(keys(filterGallery(entries, { query: '', theme: 'dev', themeLabel }))).toEqual([
    ['dev', ['bug', 'plan']],
  ])
})

test('searches title and description, ignoring accents and case', () => {
  expect(keys(filterGallery(entries, { query: 'REUNION', theme: null, themeLabel }))).toEqual([
    ['work', ['meeting']],
  ])
  expect(keys(filterGallery(entries, { query: 'etapes', theme: null, themeLabel }))).toEqual([
    ['dev', ['bug']],
  ])
})

test('searches the translated theme name', () => {
  expect(keys(filterGallery(entries, { query: 'développement', theme: null, themeLabel }))).toEqual([
    ['dev', ['bug', 'plan']],
  ])
})

test('every word must match', () => {
  expect(keys(filterGallery(entries, { query: 'note citations', theme: null, themeLabel }))).toEqual([
    ['learning', ['reading']],
  ])
  expect(filterGallery(entries, { query: 'note réunion', theme: null, themeLabel })).toEqual([])
})

test('the theme and the search combine', () => {
  expect(filterGallery(entries, { query: 'réunion', theme: 'dev', themeLabel })).toEqual([])
})

test('an empty gallery gives no group and no theme', () => {
  expect(filterGallery([], { query: '', theme: null, themeLabel })).toEqual([])
  expect(galleryThemes([])).toEqual([])
})

test('lists only the themes that have entries', () => {
  expect(galleryThemes(entries)).toEqual(['work', 'dev', 'learning'])
})

test('an entry matches when its title, description or theme name holds every word', () => {
  const entry = {
    key: 'recipe',
    theme: 'life' as const,
    title: 'Recipe',
    description: 'Ingrédients and steps.',
    body: '',
  }
  const themeLabel = () => 'Everyday life'

  expect(galleryEntryMatches(entry, 'INGREDIENTS steps', themeLabel)).toBe(true)
  expect(galleryEntryMatches(entry, 'everyday recipe', themeLabel)).toBe(true)
  expect(galleryEntryMatches(entry, '', themeLabel)).toBe(true)
  expect(galleryEntryMatches(entry, 'ingredients budget', themeLabel)).toBe(false)
})
