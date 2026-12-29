import { expect, test } from 'vitest'
import {
  clampWidth,
  columnBounds,
  defaultLayout,
  initialLayout,
  narrowColumnMax,
  parseLayout,
  screenClass,
  sidebarFitsLogo,
} from './layout'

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

test('starts a tablet with the sidebar folded when nothing is stored', () => {
  expect(parseLayout(null, 'tablet').sidebar.collapsed).toBe(true)
  expect(parseLayout(null, 'tablet').list.collapsed).toBe(false)
  expect(parseLayout(null, 'desktop').sidebar.collapsed).toBe(false)
  expect(parseLayout(null, 'phone').sidebar.collapsed).toBe(false)
})

test('keeps the stored choice on a tablet', () => {
  const raw = JSON.stringify({ sidebar: { width: 256, collapsed: false } })

  expect(parseLayout(raw, 'tablet').sidebar.collapsed).toBe(false)
})

test('classes the screen from its breakpoints', () => {
  expect(screenClass({ tablet: false, desktop: false })).toBe('phone')
  expect(screenClass({ tablet: true, desktop: false })).toBe('tablet')
  expect(screenClass({ tablet: true, desktop: true })).toBe('desktop')
})

test('derives the first-visit layout from the screen', () => {
  expect(initialLayout('tablet')).toEqual({
    sidebar: { width: columnBounds.sidebar.initial, collapsed: true },
    list: { width: columnBounds.list.initial, collapsed: false },
  })
})

test('the sidebar holds the full logo at its first width, not at its narrowest', () => {
  expect(sidebarFitsLogo(columnBounds.sidebar.initial)).toBe(true)
  expect(sidebarFitsLogo(columnBounds.sidebar.min)).toBe(false)
})

test('the full logo needs a little more room on its tile', () => {
  expect(sidebarFitsLogo(columnBounds.sidebar.initial, true)).toBe(true)
  expect(sidebarFitsLogo(212)).toBe(true)
  expect(sidebarFitsLogo(212, true)).toBe(false)
  expect(sidebarFitsLogo(222, true)).toBe(true)
})

test('a narrow window keeps room for the note next to its column', () => {
  expect(narrowColumnMax('list', 700)).toBe(360)
  expect(narrowColumnMax('list', 600)).toBe(260)
  expect(narrowColumnMax('list', 999)).toBe(columnBounds.list.max)
  expect(narrowColumnMax('list', 400)).toBe(columnBounds.list.min)
})
