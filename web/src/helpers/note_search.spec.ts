import { expect, test } from 'vitest'
import { parseSearchQuery, type Note } from '@calepin/shared'
import {
  highlightTerms,
  isRankable,
  keepMatches,
  matchingNoteIds,
  relevanceScores,
  searchQueryKey,
  targetsNotebooks,
} from './note_search'
import { NoteSearchIndex } from './search_index'
import type { NotePredicate } from './search_filters'

function note(id: string, title: string, body: string, status: Note['status'] = 'none'): Note {
  return { id, title, body, status, updated_at: '1', revision: 1 } as Note
}

const notes = [
  note('a', 'Weekly meeting', 'Agenda and budget', 'active'),
  note('b', 'Budget draft', 'Numbers for the weekly meeting'),
  note('c', 'Holiday', 'Beach'),
]
const index = new NoteSearchIndex()
index.update(notes)

function search(input: string, predicates = [] as NotePredicate[]): string[] {
  return [...matchingNoteIds({ notes, index, query: parseSearchQuery(input), predicates })].toSorted()
}

test('requires every term', () => {
  expect(search('weekly budget ')).toEqual(['a', 'b'])
  expect(search('weekly beach ')).toEqual([])
})

test('excludes words and phrases with a minus', () => {
  expect(search('weekly -draft ')).toEqual(['a'])
  expect(search('budget -"weekly meeting"')).toEqual([])
})

test('a query of exclusions alone keeps every other note', () => {
  expect(search('-beach ')).toEqual(['a', 'b'])
})

test('applies the filter predicates', () => {
  expect(search('budget ', [(item) => item.status === 'active'])).toEqual(['a'])
})

test('keeps the listed notes that matched, or all without a search', () => {
  expect(keepMatches(notes, new Set(['c'])).map((item) => item.id)).toEqual(['c'])
  expect(keepMatches(notes, null)).toHaveLength(3)
})

test('a positive book: targets notebooks, a negated one does not', () => {
  expect(targetsNotebooks(parseSearchQuery('book:Work'))).toBe(true)
  expect(targetsNotebooks(parseSearchQuery('-book:Work tag:x'))).toBe(false)
})

test('highlights the wanted terms in their fields only', () => {
  expect(highlightTerms(parseSearchQuery('plan title:road body:"due date" -old'))).toEqual({
    title: ['plan', 'road'],
    body: ['plan', 'due date'],
  })
})

test('highlights the words of a term with punctuation, as the index matched them', () => {
  expect(highlightTerms(parseSearchQuery('foo-bar "a-b"'))).toEqual({
    title: ['foo', 'bar', 'a-b'],
    body: ['foo', 'bar', 'a-b'],
  })
})

test('gives the same key to inputs parsed the same way', () => {
  expect(searchQueryKey(parseSearchQuery('  launch  TAG:home '))).toBe(
    searchQueryKey(parseSearchQuery('launch tag:home '))
  )
})

test('gives another key to another query or a term still being typed', () => {
  const key = searchQueryKey(parseSearchQuery('launch '))
  expect(searchQueryKey(parseSearchQuery('drinks '))).not.toBe(key)
  expect(searchQueryKey(parseSearchQuery('launch'))).not.toBe(key)
})

test('ranks by the texts looked for only, each adding to the score', () => {
  const one = relevanceScores(parseSearchQuery('budget '), index)
  const two = relevanceScores(parseSearchQuery('budget "weekly meeting" -beach'), index)

  expect([...one.keys()].toSorted()).toEqual(['a', 'b'])
  expect(one.get('b')).toBeGreaterThan(one.get('a') ?? Infinity)
  expect(two.get('a')).toBeGreaterThan(one.get('a') ?? Infinity)
  expect(two.has('c')).toBe(false)
})

test('filters and exclusions alone rank nothing', () => {
  expect(isRankable(parseSearchQuery('tag:x -beach'))).toBe(false)
  expect(isRankable(parseSearchQuery('tag:x beach'))).toBe(true)
  expect(isRankable(parseSearchQuery(''))).toBe(false)
})
