import { expect, test } from 'vitest'
import {
  paletteKinds,
  palettePrefixes,
  parsePaletteQuery,
  pluginPaletteItems,
  searchPalette,
  type PaletteItem,
} from './palette'
import { contribution, pluginPaletteSource } from './plugin_contributions'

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

test("turns a plugin source's items into palette items keyed by the source", () => {
  const source = contribution(
    { id: 'p', name: 'P' },
    pluginPaletteSource({ id: 'src', name: 'Snippets', items: () => [], choose: () => undefined })
  )

  expect(pluginPaletteItems(source, [{ id: 'a', label: 'Alpha' }])).toEqual([
    {
      key: 'plugin:p.src:a',
      kind: 'plugin',
      target: 'a',
      label: 'Alpha',
      source: { key: 'p.src', name: 'Snippets' },
    },
  ])
})

test('never narrows to plugin items with a prefix', () => {
  expect(Object.values(palettePrefixes).flat()).not.toContain('plugin')
})
