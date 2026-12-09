import { expect, test } from 'vitest'
import { paletteKinds, parsePaletteQuery, searchPalette, type PaletteItem } from './palette'

const item = (kind: PaletteItem['kind'], label: string): PaletteItem => ({
  key: `${kind}:${label}`,
  kind,
  target: label,
  label,
})

const items = [
  item('command', 'New note'),
  item('command', 'Toggle preview'),
  item('notebook', 'Work / Projects'),
  item('tag', 'project'),
  item('heading', 'Next steps'),
  item('task', 'Write the notes'),
]

test('splits a known prefix from the searched text', () => {
  expect(parsePaletteQuery('> new')).toEqual({ kinds: ['command'], text: 'new' })
  expect(parsePaletteQuery('#proj')).toEqual({ kinds: ['tag'], text: 'proj' })
  expect(parsePaletteQuery('@')).toEqual({ kinds: ['heading', 'task'], text: '' })
  expect(parsePaletteQuery(' plain ')).toEqual({ kinds: paletteKinds, text: 'plain' })
})

test('searches every kind by fuzzy match, best first', () => {
  expect(searchPalette(items, 'proj').map((found) => found.label)).toEqual(['project', 'Work / Projects'])
})

test('narrows the search to the prefix kinds', () => {
  expect(searchPalette(items, '>e').map((found) => found.label)).toEqual(['New note', 'Toggle preview'])
  expect(searchPalette(items, '@').map((found) => found.kind)).toEqual(['heading', 'task'])
})

test('returns everything for an empty query, within the limit', () => {
  expect(searchPalette(items, '')).toHaveLength(items.length)
  expect(searchPalette(items, '', 2)).toHaveLength(2)
})
