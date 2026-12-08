import { expect, test } from 'vitest'
import { foldText, hasExactTitle, parseLinkQuery, rankNotes } from './note_link_query'

const note = (id: string, title: string, updated_at = '2026-01-01T00:00:00Z', trashed_at: string | null = null) => ({
  id,
  title,
  updated_at,
  trashed_at,
})

test('parses a plain title', () => {
  expect(parseLinkQuery(' Plan ')).toEqual({ title: 'Plan', heading: null, lines: null })
})

test('parses a heading target', () => {
  expect(parseLinkQuery('Plan#Budget 2026')).toEqual({ title: 'Plan', heading: 'Budget 2026', lines: null })
})

test('parses a line and a line range', () => {
  expect(parseLinkQuery('Plan:12')).toEqual({ title: 'Plan', heading: null, lines: { from: 12, to: 12 } })
  expect(parseLinkQuery('Plan:20-12')).toEqual({ title: 'Plan', heading: null, lines: { from: 12, to: 20 } })
})

test('folds case and accents', () => {
  expect(foldText('Été')).toBe('ete')
})

test('ranks exact, prefix then substring matches, recent first', () => {
  const notes = [
    note('a', 'Old plan', '2026-01-01T00:00:00Z'),
    note('b', 'Plan', '2026-01-01T00:00:00Z'),
    note('c', 'Planning', '2026-01-02T00:00:00Z'),
    note('d', 'Plane', '2026-01-03T00:00:00Z'),
    note('e', 'Other'),
  ]
  expect(rankNotes(notes, 'plan').map(({ id }) => id)).toEqual(['b', 'd', 'c', 'a'])
})

test('skips trashed notes and honours the limit', () => {
  const notes = [note('a', 'Plan', undefined, '2026-01-01T00:00:00Z'), note('b', 'Plan 2'), note('c', 'Plan 3')]
  expect(rankNotes(notes, 'plan', 1).map(({ id }) => id)).toEqual(['b'])
})

test('an empty query lists recent notes', () => {
  const notes = [note('a', 'A', '2026-01-01T00:00:00Z'), note('b', 'B', '2026-02-01T00:00:00Z')]
  expect(rankNotes(notes, '').map(({ id }) => id)).toEqual(['b', 'a'])
})

test('detects an existing title', () => {
  expect(hasExactTitle([note('a', 'Été')], 'ete')).toBe(true)
  expect(hasExactTitle([note('a', 'Été', undefined, 'x')], 'ete')).toBe(false)
})
