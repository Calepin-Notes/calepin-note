import { expect, test } from 'vitest'
import type { Note, SearchTerm } from '@calepin/shared'
import { NoteSearchIndex, noteVersion, searchPatterns, searchWords } from './search_index'

function note(id: string, title: string, body: string, updatedAt = '1', revision = 1): Note {
  return { id, title, body, updated_at: updatedAt, revision } as Note
}

function term(text: string, overrides: Partial<SearchTerm> = {}): SearchTerm {
  return { field: 'any', text, phrase: false, negated: false, partial: false, ...overrides }
}

function indexOf(notes: Note[]): NoteSearchIndex {
  const index = new NoteSearchIndex()
  index.update(notes)
  return index
}

const notes = [
  note('a', 'Weekly meeting', 'Agenda for the café'),
  note('b', 'Groceries', 'Bread, milk and coffee for the meeting'),
  note('c', 'Ideas', 'Use C# -> fast'),
]

test('matches whole words in the title and the body, accents ignored', () => {
  expect([...indexOf(notes).idsFor(term('cafe'))]).toEqual(['a'])
  expect([...indexOf(notes).idsFor(term('MEETING'))].toSorted()).toEqual(['a', 'b'])
})

test('matches the term being typed as a prefix only', () => {
  const index = indexOf(notes)

  expect([...index.idsFor(term('meet'))]).toEqual([])
  expect([...index.idsFor(term('meet', { partial: true }))].toSorted()).toEqual(['a', 'b'])
})

test('restricts a term to its field', () => {
  expect([...indexOf(notes).idsFor(term('meeting', { field: 'title' }))]).toEqual(['a'])
  expect([...indexOf(notes).idsFor(term('meeting', { field: 'body' }))]).toEqual(['b'])
})

test('requires every word of a term', () => {
  expect([...indexOf(notes).idsFor(term('bread-coffee'))]).toEqual(['b'])
})

test('matches a phrase as a sequence of characters', () => {
  const index = indexOf(notes)

  expect([...index.idsFor(term('for the cafe', { phrase: true }))]).toEqual(['a'])
  expect([...index.idsFor(term('the for', { phrase: true }))]).toEqual([])
})

test('matches a term without letters as text', () => {
  expect([...indexOf(notes).idsFor(term('->'))]).toEqual(['c'])
})

test('re-indexes changed notes and drops removed ones', () => {
  const index = indexOf(notes)

  const changed = index.update([note('a', 'Renamed', 'nothing', '2'), notes[1] as Note])

  expect(changed).toBe(true)
  expect(index.size).toBe(2)
  expect([...index.idsFor(term('renamed'))]).toEqual(['a'])
  expect([...index.idsFor(term('weekly'))]).toEqual([])
  expect(index.folded('c')).toBeUndefined()
})

test('skips notes whose version did not change', () => {
  const index = indexOf(notes)

  expect(index.update([...notes])).toBe(false)
})

test('keeps folded copies for phrase matching and snippets', () => {
  expect(indexOf(notes).folded('a')).toEqual({
    title: { folded: 'weekly meeting', runs: null, sourceLength: 14 },
    body: { folded: 'agenda for the cafe', runs: null, sourceLength: 19 },
  })
})

test('re-indexes a note whose revision changed with the same modification time', () => {
  const index = indexOf(notes)

  const changed = index.update([note('a', 'Pulled', 'from the server', '1', 2), ...notes.slice(1)])

  expect(changed).toBe(true)
  expect([...index.idsFor(term('pulled'))]).toEqual(['a'])
})

test('tells versions apart by revision and modification time', () => {
  expect(noteVersion({ revision: 2, updated_at: '1' })).not.toBe(
    noteVersion({ revision: 1, updated_at: '1' })
  )
})

test('indexes at most the given number of changed notes, and counts the rest', () => {
  const index = new NoteSearchIndex()

  expect(index.update(notes, 2)).toBe(true)
  expect(index.size).toBe(2)
  expect(index.staleCount(notes)).toBe(1)
  index.update(notes, 2)
  expect(index.staleCount(notes)).toBe(0)
})

test('splits a term into the words the index looks for', () => {
  expect(searchWords({ text: 'foo-bar', phrase: false })).toEqual(['foo', 'bar'])
  expect(searchWords({ text: 'foo-bar', phrase: true })).toEqual(['foo-bar'])
  expect(searchWords({ text: '->', phrase: false })).toEqual(['->'])
})

test('matches complete words whole and the word being typed as a prefix', () => {
  expect(searchPatterns({ text: 'c#', phrase: false, partial: false })).toEqual([{ text: 'c', mode: 'word' }])
  expect(searchPatterns({ text: 'laun', phrase: false, partial: true })).toEqual([
    { text: 'laun', mode: 'prefix' },
  ])
})

test('matches phrases and terms without words anywhere in the text', () => {
  expect(searchPatterns({ text: 'a b', phrase: true, partial: false })).toEqual([
    { text: 'a b', mode: 'text' },
  ])
  expect(searchPatterns({ text: '->', phrase: false, partial: false })).toEqual([
    { text: '->', mode: 'text' },
  ])
})
