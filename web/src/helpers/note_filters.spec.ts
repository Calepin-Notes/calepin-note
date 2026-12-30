import { expect, test } from 'vitest'
import type { Note } from '@calepin/shared'
import { buildNote } from './entities'
import {
  allowsNewNotes,
  countByNotebook,
  countInScope,
  filterNotes,
  sameView,
  sortNotes,
  type FilterContext,
} from './note_filters'

function note(id: string, changes: Partial<Note> = {}): Note {
  return {
    ...buildNote({ userId: 'u', id, now: '2026-01-01T00:00:00.000Z' }, { notebookId: 'a' }),
    ...changes,
  }
}

const notes = [
  note('1', { title: 'Beta', notebook_id: 'a', updated_at: '2026-01-03T00:00:00.000Z' }),
  note('2', { title: 'alpha', notebook_id: 'b', status: 'active', updated_at: '2026-01-02T00:00:00.000Z' }),
  note('3', { title: 'Gamma', notebook_id: 'a', pinned: true }),
  note('4', { title: 'Trashed', notebook_id: 'a', trashed_at: '2026-01-05T00:00:00.000Z' }),
  note('5', { title: 'Deleted', notebook_id: 'a', deleted_at: '2026-01-05T00:00:00.000Z' }),
]

const context: FilterContext = {
  notebookScope: new Set(['a']),
  tagsByNote: new Map([['2', new Set(['t1'])]]),
  workspaceScope: null,
  conflictCopyIds: new Set(['3', '4']),
}

const ids = (list: Note[]) => list.map((n) => n.id)

test('all excludes trashed and deleted notes', () => {
  expect(ids(filterNotes(notes, { kind: 'all' }, context))).toEqual(['1', '2', '3'])
})

test('trash shows only trashed notes', () => {
  expect(ids(filterNotes(notes, { kind: 'trash' }, context))).toEqual(['4'])
})

test('filters by notebook scope, tag and status', () => {
  expect(ids(filterNotes(notes, { kind: 'notebook', id: 'a' }, context))).toEqual(['1', '3'])
  expect(ids(filterNotes(notes, { kind: 'tag', id: 't1' }, context))).toEqual(['2'])
  expect(ids(filterNotes(notes, { kind: 'status', status: 'active' }, context))).toEqual(['2'])
})

test('restricts to the workspace', () => {
  expect(ids(filterNotes(notes, { kind: 'all' }, { ...context, workspaceScope: new Set(['b']) }))).toEqual([
    '2',
  ])
})

test('sorts with pinned first', () => {
  const live = filterNotes(notes, { kind: 'all' }, context)
  expect(ids(sortNotes(live, 'updated'))).toEqual(['3', '1', '2'])
  expect(ids(sortNotes(live, 'title'))).toEqual(['3', '2', '1'])
  expect(ids(sortNotes(live, 'created'))[0]).toBe('3')
})

test('counts live notes per notebook and per scope', () => {
  const counts = countByNotebook(notes)
  expect(counts.get('a')).toBe(2)
  expect(counts.get('b')).toBe(1)
  expect(countInScope(counts, new Set(['a', 'b', 'c']))).toBe(3)
})

test('compares views', () => {
  expect(sameView({ kind: 'notebook', id: 'a' }, { kind: 'notebook', id: 'a' })).toBe(true)
  expect(sameView({ kind: 'notebook', id: 'a' }, { kind: 'tag', id: 'a' })).toBe(false)
  expect(sameView({ kind: 'all' }, { kind: 'trash' })).toBe(false)
})

test('conflicts shows only live conflict copies', () => {
  expect(ids(filterNotes(notes, { kind: 'conflicts' }, context))).toEqual(['3'])
})

test('allows new notes everywhere but in the trash and the conflicts', () => {
  expect(allowsNewNotes({ kind: 'all' })).toBe(true)
  expect(allowsNewNotes({ kind: 'trash' })).toBe(false)
  expect(allowsNewNotes({ kind: 'conflicts' })).toBe(false)
})

test('sorts by score under the pinned notes, ties in the chosen order', () => {
  const listed = [
    note('pinned', { title: 'Z', pinned: true }),
    note('low', { title: 'A' }),
    note('tie-b', { title: 'B' }),
    note('tie-a', { title: 'Aa' }),
  ]
  const scores = new Map([
    ['pinned', 1],
    ['low', 1],
    ['tie-b', 5],
    ['tie-a', 5],
  ])

  expect(sortNotes(listed, 'title', scores).map((item) => item.id)).toEqual([
    'pinned',
    'tie-a',
    'tie-b',
    'low',
  ])
})
