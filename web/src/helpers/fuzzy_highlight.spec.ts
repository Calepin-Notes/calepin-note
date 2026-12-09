import { expect, test } from 'vitest'
import { fuzzySegments, matchedSegments } from './fuzzy_highlight'

test('groups matched and unmatched characters into runs', () => {
  expect(matchedSegments('New note', [0, 1, 4])).toEqual([
    { text: 'Ne', match: true },
    { text: 'w ', match: false },
    { text: 'n', match: true },
    { text: 'ote', match: false },
  ])
})

test('returns no segment for an empty text', () => {
  expect(matchedSegments('', [])).toEqual([])
})

test('highlights the characters a fuzzy query matched', () => {
  expect(fuzzySegments('Écrire', 'ec')).toEqual([
    { text: 'Éc', match: true },
    { text: 'rire', match: false },
  ])
})

test('leaves the text unmarked when the query does not match', () => {
  expect(fuzzySegments('Tags', 'zz')).toEqual([{ text: 'Tags', match: false }])
})

test('keeps a decomposed accent with its letter and indexes after an emoji', () => {
  expect(fuzzySegments('😀 Cafe\u0301', 'e')).toEqual([
    { text: '😀 Caf', match: false },
    { text: 'e\u0301', match: true },
  ])
})
