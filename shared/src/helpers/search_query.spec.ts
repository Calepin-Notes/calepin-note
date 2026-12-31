import { expect, test } from 'vitest'
import { isBlankSearch, parseSearchQuery, type SearchTerm } from './search_query.js'

function term(text: string, overrides: Partial<SearchTerm> = {}): SearchTerm {
  return {
    field: 'any',
    text,
    phrase: false,
    negated: false,
    partial: false,
    ...overrides,
  }
}

test('parses plain words, the last one still being typed', () => {
  expect(parseSearchQuery('weekly meet').terms).toEqual([
    term('weekly'),
    term('meet', { partial: true }),
  ])
})

test('a trailing space completes the last word', () => {
  expect(parseSearchQuery('meet ').terms).toEqual([term('meet')])
})

test('reads a quoted phrase as one term', () => {
  expect(parseSearchQuery('"weekly  meeting" notes').terms).toEqual([
    term('weekly meeting', { phrase: true }),
    term('notes', { partial: true }),
  ])
})

test('an unclosed quote runs to the end and stays partial', () => {
  expect(parseSearchQuery('"weekly mee').terms).toEqual([
    term('weekly mee', { phrase: true, partial: true }),
  ])
})

test('excludes words and phrases with a minus', () => {
  expect(parseSearchQuery('-draft -"old plan" x').terms).toEqual([
    term('draft', { negated: true }),
    term('old plan', { phrase: true, negated: true }),
    term('x', { partial: true }),
  ])
})

test('reads title: and body: as text terms on one field', () => {
  expect(parseSearchQuery('title:plan body:"due date" -body:todo ').terms).toEqual([
    term('plan', { field: 'title' }),
    term('due date', { field: 'body', phrase: true }),
    term('todo', { field: 'body', negated: true }),
  ])
})

test('reads book:, tag: and status: as filters, quoted values included', () => {
  expect(parseSearchQuery('book:"Side projects" tag:home -status:dropped').filters).toEqual([
    { kind: 'book', value: 'Side projects', negated: false },
    { kind: 'tag', value: 'home', negated: false },
    { kind: 'status', value: 'dropped', negated: true },
  ])
})

test('qualifiers are case-insensitive', () => {
  expect(parseSearchQuery('TAG:Home').filters).toEqual([
    { kind: 'tag', value: 'Home', negated: false },
  ])
})

test('keeps an unknown qualifier as text', () => {
  expect(parseSearchQuery('http://example.test').terms).toEqual([
    term('http://example.test', { partial: true }),
  ])
})

test('ignores incomplete pieces: a lone minus, an empty qualifier or quote', () => {
  expect(parseSearchQuery('- tag: "" ')).toEqual({ terms: [], filters: [] })
})

test('an empty input is a blank search', () => {
  expect(isBlankSearch(parseSearchQuery('   '))).toBe(true)
})

test('a filter alone is not a blank search', () => {
  expect(isBlankSearch(parseSearchQuery('tag:home'))).toBe(false)
})
