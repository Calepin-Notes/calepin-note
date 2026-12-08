import { expect, test } from 'vitest'
import { clampWidth, columnBounds, defaultLayout, parseLayout } from './layout'

test('clamps widths to the column bounds', () => {
  expect(clampWidth('sidebar', 10)).toBe(columnBounds.sidebar.min)
  expect(clampWidth('list', 10_000)).toBe(columnBounds.list.max)
  expect(clampWidth('list', 300.4)).toBe(300)
})

test('parses a stored layout', () => {
  const raw = JSON.stringify({ sidebar: { width: 300, collapsed: true }, list: { width: 9999 } })
  expect(parseLayout(raw)).toEqual({
    sidebar: { width: 300, collapsed: true },
    list: { width: columnBounds.list.max, collapsed: false },
  })
})

test('falls back to defaults on missing or corrupt data', () => {
  expect(parseLayout(null)).toEqual(defaultLayout())
  expect(parseLayout('{oops')).toEqual(defaultLayout())
})
