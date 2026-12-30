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

/** Two notebooks "Projects", one of them named with a slash, and a deeper one. */
const sameNames: FilterSources = {
  ...sources,
  notebooks: [
    notebook('work', 'Work'),
    notebook('work-projects', 'Projects', 'work'),
    notebook('work-2026', '2026', 'work-projects'),
    notebook('home', 'Maison'),
    notebook('home-projects', 'Projects', 'home'),
    notebook('top-projects', 'Projects'),
    notebook('slash', 'Clients/Été', 'home'),
  ],
}

function notebooksFor(value: string, from: FilterSources = sameNames): string[] {
  const [predicate] = filterPredicates([{ kind: 'book', value, negated: false }], from)
  return from.notebooks.map((item) => item.id).filter((id) => predicate?.(note('n', id)))
}

test('book: with a name keeps every notebook of that name', () => {
  expect(notebooksFor('Projects')).toEqual(['work-projects', 'work-2026', 'home-projects', 'top-projects'])
})

test.each(['Work/Projects', 'work / PROJECTS', '/Work/Projects', 'Work/Projects/'])(
  'book: with the path %s tells apart notebooks of the same name',
  (value) => {
    expect(notebooksFor(value)).toEqual(['work-projects', 'work-2026'])
  }
)

test('book: with a leading slash names a top-level notebook only', () => {
  expect(notebooksFor('/Projects')).toEqual(['top-projects'])
  expect(notebooksFor('/2026')).toEqual([])
})

test('book: accepts the end of a path when none starts with it', () => {
  expect(notebooksFor('Projects/2026')).toEqual(['work-2026'])
  expect(notebooksFor('jects/2026')).toEqual([])
})

test('book: finds a notebook whose name holds a slash, by name and by path', () => {
  expect(notebooksFor('clients/ete')).toEqual(['slash'])
  expect(notebooksFor('Maison/Clients/Été')).toEqual(['slash'])
})

test('book: searches both the notebook named like a path and the one at that path', () => {
  const both = {
    ...sources,
    notebooks: [
      notebook('a', 'A'),
      notebook('a-b', 'B', 'a'),
      notebook('named', 'A/B'),
      notebook('x', 'X'),
      notebook('x-a', 'A', 'x'),
      notebook('x-a-b', 'B', 'x-a'),
    ],
  }

  expect(notebooksFor('A/B', both)).toEqual(['a-b', 'named'])
})

test('book: with a path that names nothing matches nothing', () => {
  expect(notebooksFor('Work/Missing')).toEqual([])
  expect(notebooksFor('/')).toEqual([])
})
