import { expect, test } from 'vitest'
import type { Note } from '@calepin/shared'
import { buildNotebook } from './entities'
import { noteFixture, tagFixture } from '@/test/components'
import { searchLocalNotes } from './local_api_search'
import type { FilterSources } from './search_filters'

const context = (id: string) => ({ userId: 'user-1', id, now: '2026-01-15T10:00:00.000Z' })
const work = buildNotebook(context('nb-work'), { name: 'Work', parentId: null, position: 1 })
const home = buildNotebook(context('nb-home'), { name: 'Home', parentId: null, position: 2 })
const idea = tagFixture({ id: 'tag-idea', name: 'Idea' })

function note(id: string, fields: Partial<Note>): Note {
  return noteFixture({
    id,
    notebook_id: work.id,
    updated_at: `2026-01-1${id.at(-1)}T10:00:00.000Z`,
    ...fields,
  })
}

const notes = [
  note('n1', { title: 'Café plans', body: 'Meet at noon' }),
  note('n2', { title: 'Garden', body: 'Plant the café roses', notebook_id: home.id, status: 'active' }),
  note('n3', { title: 'Old café', trashed_at: '2026-01-20T10:00:00.000Z' }),
  note('n4', { title: 'Taxes', body: 'File them' }),
]

const sources: FilterSources = {
  notebooks: [work, home],
  tags: [idea],
  tagIdsByNote: new Map([['n4', new Set([idea.id])]]),
  statusNames: new Map([['active', 'active']]),
}

const ids = (found: readonly Note[]) => found.map((found) => found.id)

test('lists the latest live notes without a query', () => {
  expect(ids(searchLocalNotes(notes, { limit: 20 }, sources))).toEqual(['n4', 'n2', 'n1'])
})

test('finds words with accents ignored, in titles and bodies', () => {
  expect(ids(searchLocalNotes(notes, { query: 'cafe', limit: 20 }, sources))).toEqual(['n2', 'n1'])
})

test('leaves trashed notes out', () => {
  expect(ids(searchLocalNotes(notes, { query: 'old', limit: 20 }, sources))).toEqual([])
})

test('understands the qualifiers of the app search', () => {
  expect(ids(searchLocalNotes(notes, { query: 'cafe book:home', limit: 20 }, sources))).toEqual(['n2'])
})

test('narrows by notebook name or id, tag and status', () => {
  expect(ids(searchLocalNotes(notes, { notebook: 'work', limit: 20 }, sources))).toEqual(['n4', 'n1'])
  expect(ids(searchLocalNotes(notes, { notebook: home.id, limit: 20 }, sources))).toEqual(['n2'])
  expect(ids(searchLocalNotes(notes, { tag: 'idea', limit: 20 }, sources))).toEqual(['n4'])
  expect(ids(searchLocalNotes(notes, { status: 'active', limit: 20 }, sources))).toEqual(['n2'])
})

test('an unknown notebook matches nothing', () => {
  expect(searchLocalNotes(notes, { notebook: 'Nowhere', limit: 20 }, sources)).toEqual([])
})

test('returns at most the limit', () => {
  expect(ids(searchLocalNotes(notes, { limit: 1 }, sources))).toEqual(['n4'])
})
