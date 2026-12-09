import { expect, test } from 'vitest'
import type { Note, Notebook, NoteStatus, SearchFilter, Tag } from '@calepin/shared'
import { filterPredicates, nameKey, statusNames, type FilterSources } from './search_filters'

const base = { user_id: 'u', created_at: '', updated_at: '', deleted_at: null }

function notebook(id: string, name: string, parentId: string | null = null): Notebook {
  return { ...base, id, name, parent_id: parentId } as Notebook
}

function note(id: string, notebookId: string, status: NoteStatus = 'none'): Note {
  return { ...base, id, notebook_id: notebookId, status } as Note
}

const labels = [
  { none: 'Sans statut', active: 'Actif', on_hold: 'En attente', completed: 'Terminé', dropped: 'Abandonné' },
]

const sources: FilterSources = {
  notebooks: [notebook('work', 'Work'), notebook('sub', 'Projects', 'work'), notebook('home', 'Maison')],
  tags: [{ ...base, id: 't1', name: 'Idée', color: 'mint' } as Tag],
  tagIdsByNote: new Map([['n1', new Set(['t1'])]]),
  statusNames: statusNames(labels),
}

const notes = [note('n1', 'sub', 'active'), note('n2', 'home', 'on_hold'), note('n3', 'work')]

function matching(filter: SearchFilter): string[] {
  const [predicate] = filterPredicates([filter], sources)
  return notes.filter((item) => predicate?.(item)).map((item) => item.id)
}

test('compares names without case, accents, spaces, underscores or a leading #', () => {
  expect(nameKey('#On_Hold ')).toBe(nameKey('on hold'))
  expect(nameKey('Idée')).toBe('idee')
})

test('accepts the status keys and their labels', () => {
  const names = statusNames(labels)

  expect(names.get(nameKey('on_hold'))).toBe('on_hold')
  expect(names.get(nameKey('en attente'))).toBe('on_hold')
  expect(names.get(nameKey('termine'))).toBe('completed')
})

test('book: covers the notebook and its subnotebooks', () => {
  expect(matching({ kind: 'book', value: 'work', negated: false })).toEqual(['n1', 'n3'])
})

test('tag: matches the tag name, accents ignored', () => {
  expect(matching({ kind: 'tag', value: '#idee', negated: false })).toEqual(['n1'])
})

test('status: matches a key or a label', () => {
  expect(matching({ kind: 'status', value: 'En attente', negated: false })).toEqual(['n2'])
})

test('a negated filter keeps the other notes', () => {
  expect(matching({ kind: 'book', value: 'Maison', negated: true })).toEqual(['n1', 'n3'])
})

test('an unknown name matches nothing', () => {
  expect(matching({ kind: 'tag', value: 'missing', negated: false })).toEqual([])
  expect(matching({ kind: 'status', value: 'missing', negated: false })).toEqual([])
})
