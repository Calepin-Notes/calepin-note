import { expect, test } from 'vitest'
import { findMatches, foldedMatches, stepMatch } from './text_search'

test('finds every occurrence, ignoring case', () => {
  expect(findMatches('Abc abc ABC', 'abc')).toEqual([
    { start: 0, end: 3 },
    { start: 4, end: 7 },
    { start: 8, end: 11 },
  ])
})

test('ignores accents and maps offsets back to the original text', () => {
  const text = 'Un été, une ete'
  expect(findMatches(text, 'ete').map(({ start, end }) => text.slice(start, end))).toEqual(['été', 'ete'])
})

test('handles decomposed accents and emoji before the match', () => {
  const text = '😀 café café'
  expect(findMatches(text, 'café').map(({ start, end }) => text.slice(start, end))).toEqual(['café', 'café'])
})

test('returns nothing for an empty query or no match', () => {
  expect(findMatches('abc', '')).toEqual([])
  expect(findMatches('abc', 'z')).toEqual([])
})

test('steps through matches with wrap-around', () => {
  expect(stepMatch(0, 3, 1)).toBe(1)
  expect(stepMatch(2, 3, 1)).toBe(0)
  expect(stepMatch(0, 3, -1)).toBe(2)
  expect(stepMatch(-1, 3, 1)).toBe(0)
  expect(stepMatch(0, 0, 1)).toBe(-1)
})

test('matches a phrase across a line break, as the search does', () => {
  const text = 'weekly\nreunion'

  expect(findMatches(text, 'Weekly Réunion')).toEqual([{ start: 0, end: text.length }])
})

test('matches a complete word only as a whole word', () => {
  expect(findMatches('cat concat cats cat.', 'cat', 'word')).toEqual([
    { start: 0, end: 3 },
    { start: 16, end: 19 },
  ])
})

test('matches the word being typed at the start of words only', () => {
  expect(findMatches('cat concat cats', 'cat', 'prefix')).toEqual([
    { start: 0, end: 3 },
    { start: 11, end: 14 },
  ])
})

test('never matches a word inside another one, for one letter either', () => {
  expect(findMatches('c# and code', 'c', 'word')).toEqual([{ start: 0, end: 1 }])
})

test('takes punctuation as a word boundary, like the index', () => {
  expect(findMatches("l'été (cat)", 'ete', 'word')).toEqual([{ start: 2, end: 5 }])
  expect(findMatches("l'été (cat)", 'cat', 'word')).toEqual([{ start: 7, end: 10 }])
})

test('matches a text with regular expression characters literally', () => {
  expect(foldedMatches('a (b)* c', { text: '(b)*', mode: 'text' })).toEqual([{ start: 2, end: 6 }])
})

test('matches a phrase across a run of white space', () => {
  const text = 'launch  \nparty'

  expect(findMatches(text, 'launch party')).toEqual([{ start: 0, end: text.length }])
})
