import { expect, test } from 'vitest'
import type { Note, SearchTerm } from '@calepin/shared'
import { NoteSearchIndex } from './search_index'

function note(id: string, title: string, body: string, updatedAt = '1'): Note {
  return { id, title, body, updated_at: updatedAt } as Note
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
  expect(indexOf(notes).folded('a')).toEqual({ title: 'weekly meeting', body: 'agenda for the cafe' })
})
