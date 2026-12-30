import { expect, test } from 'vitest'
import type { Note, SearchTerm } from '@calepin/shared'
import { NoteSearchIndex, noteVersion, searchWords } from './search_index'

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

test('matches a phrase cut by inline formatting, and the formatting itself', () => {
  const index = indexOf([
    note('a', 'Bold', 'The launch **party** is on'),
    note('b', 'Link', 'The [launch](https://example.com) party'),
    note('c', 'Neither', 'The launch of the party'),
  ])

  expect([...index.idsFor(term('launch party', { phrase: true }))]).toEqual(['a', 'b'])
  expect([...index.idsFor(term('launch party', { phrase: true, field: 'body' }))]).toEqual(['a', 'b'])
  expect([...index.idsFor(term('launch party', { phrase: true, field: 'title' }))]).toEqual([])
  expect([...index.idsFor(term('launch **party', { phrase: true }))]).toEqual(['a'])
})

test('follows a changed note for phrases cut by formatting', () => {
  const index = indexOf([note('a', 'Bold', 'launch **party**')])
  const phrase = term('launch party', { phrase: true })
  expect([...index.idsFor(phrase)]).toEqual(['a'])

  index.update([note('a', 'Bold', 'launch **day**', '2')])

  expect([...index.idsFor(phrase)]).toEqual([])
  expect(index.plain('a')?.text).toBe('launch day')
  index.prune([])
  expect(index.plain('a')).toBeNull()
})

test('has no plain copy of a body without formatting', () => {
  expect(indexOf(notes).plain('a')).toBeNull()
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
    title: { folded: 'weekly meeting', offsets: null, sourceLength: 14 },
    body: { folded: 'agenda for the cafe', offsets: null, sourceLength: 19 },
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

test('lists stale notes from summaries and indexes full notes put later', () => {
  const index = indexOf([notes[0] as Note])
  const summaries = notes.map(({ id, revision, updated_at }) => ({ id, revision, updated_at }))

  expect(index.staleIds(summaries)).toEqual(['b', 'c'])
  index.put([notes[1] as Note])

  expect(index.staleIds(summaries)).toEqual(['c'])
  expect(index.body('b')).toBe('Bread, milk and coffee for the meeting')
})

test('prunes the notes no longer listed, bodies included', () => {
  const index = indexOf(notes)

  expect(index.prune([{ id: 'a', revision: 1, updated_at: '1' }])).toBe(true)

  expect(index.size).toBe(1)
  expect(index.body('b')).toBeUndefined()
  expect(index.prune([{ id: 'a', revision: 1, updated_at: '1' }])).toBe(false)
})

test('splits a term into the words the index looks for', () => {
  expect(searchWords({ text: 'foo-bar', phrase: false })).toEqual(['foo', 'bar'])
  expect(searchWords({ text: 'foo-bar', phrase: true })).toEqual(['foo-bar'])
  expect(searchWords({ text: '->', phrase: false })).toEqual(['->'])
})

test('scores a word of the title above one of the body, and the ids stay those of idsFor', () => {
  const index = indexOf([note('body', 'Notes', 'the launch plan'), note('title', 'Launch', 'the other plan')])

  for (const wanted of [term('launch'), term('launch', { phrase: true })]) {
    const scores = index.scoresFor(wanted)

    expect(new Set(scores.keys())).toEqual(index.idsFor(wanted))
    expect(scores.get('title')).toBeGreaterThan(scores.get('body') ?? Infinity)
  }
})
