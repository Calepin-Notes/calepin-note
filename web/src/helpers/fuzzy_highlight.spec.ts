import { expect, test } from 'vitest'
import { fuzzySegments, matchedSegments } from './fuzzy_highlight'

test('groups matched and unmatched characters into runs', () => {
  expect(matchedSegments('New note', [0, 1, 4])).toEqual([
    { text: 'Ne', matched: true },
    { text: 'w ', matched: false },
    { text: 'n', matched: true },
    { text: 'ote', matched: false },
  ])
})

test('returns no segment for an empty text', () => {
  expect(matchedSegments('', [])).toEqual([])
})

test('highlights the characters a fuzzy query matched', () => {
  expect(fuzzySegments('Écrire', 'ec')).toEqual([
    { text: 'Éc', matched: true },
    { text: 'rire', matched: false },
  ])
})

test('leaves the text unmarked when the query does not match', () => {
  expect(fuzzySegments('Tags', 'zz')).toEqual([{ text: 'Tags', matched: false }])
})

test('keeps a decomposed accent with its letter and indexes after an emoji', () => {
  expect(fuzzySegments('😀 Cafe\u0301', 'e')).toEqual([
    { text: '😀 Caf', matched: false },
    { text: 'e\u0301', matched: true },
  ])
})
