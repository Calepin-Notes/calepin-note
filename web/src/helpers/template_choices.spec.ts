import { expect, test } from 'vitest'
import { buildTemplate } from './entities'
import type { CatalogTemplate } from '@/templates_catalog/catalog'
import { templateChoices } from './template_choices'

const context = { userId: 'u', now: '2026-12-18T10:00:00.000Z' }
const mine = [
  buildTemplate({ ...context, id: 't1' }, { title: 'Daily' }),
  buildTemplate({ ...context, id: 't2' }, { title: 'Meeting' }),
]
const entry = (key: string, theme: CatalogTemplate['theme'], title: string): CatalogTemplate => ({
  key,
  theme,
  title,
  description: '',
  body: '',
})
const gallery = [
  entry('bug', 'dev', 'Bug report'),
  entry('meeting-notes', 'work', 'Meeting notes'),
  entry('recipe', 'life', 'Recipe'),
]
const ids = (result: ReturnType<typeof templateChoices>) =>
  result.groups.map((group) => [group.id, group.choices.map((choice) => choice.id)])

test('offers the blank note, the user templates, then the gallery by theme', () => {
  const result = templateChoices({ blankTitle: 'Blank note', templates: mine, gallery, query: '' })

  expect(ids(result)).toEqual([
    ['own', ['blank', 't1', 't2']],
    ['gallery-work', ['catalog:meeting-notes']],
    ['gallery-dev', ['catalog:bug']],
    ['gallery-life', ['catalog:recipe']],
  ])
  expect(result.flat.map((choice) => choice.id)).toEqual([
    'blank',
    't1',
    't2',
    'catalog:meeting-notes',
    'catalog:bug',
    'catalog:recipe',
  ])
})

test('the search covers the user templates and the gallery, groups without match dropped', () => {
  const result = templateChoices({ blankTitle: null, templates: mine, gallery, query: 'meet' })

  expect(ids(result)).toEqual([
    ['own', ['t2']],
    ['gallery-work', ['catalog:meeting-notes']],
  ])
})

test('without gallery entries, only the user templates are offered', () => {
  const result = templateChoices({ blankTitle: null, templates: mine, gallery: [], query: '' })

  expect(ids(result)).toEqual([['own', ['t1', 't2']]])
})

test('without user templates, the gallery comes first', () => {
  const result = templateChoices({ blankTitle: null, templates: [], gallery, query: 'rec' })

  expect(result.flat.map((choice) => choice.kind)).toEqual(['catalog'])
  expect(result.flat[0]?.kind === 'catalog' && result.flat[0].entry.key).toBe('recipe')
})

test('nothing to offer gives no group', () => {
  expect(templateChoices({ blankTitle: null, templates: [], gallery: [], query: '' })).toEqual({
    groups: [],
    flat: [],
  })
})
