import { noteStatuses, type NoteStatus, type Notebook, type SearchFilter, type Tag } from '@calepin/shared'
import { foldText } from './text_fold'
import type { ListedNote } from './note_summary'
import { descendantIds, notebookPathLabels } from './notebook_tree'

/**
 * The metadata qualifiers of the note search (SPEC §8.5): `book:` (the
 * notebook and its subnotebooks, by name or by path), `tag:` and `status:`,
 * matched by name with case and accents ignored.
 */
export interface FilterSources {
  /** Notebooks, deleted ones included (their trashed notes are still searched). */
  notebooks: readonly Notebook[]
  tags: readonly Tag[]
  tagIdsByNote: ReadonlyMap<string, ReadonlySet<string>>
  /** Status of each accepted name (see `statusNames`). */
  statusNames: ReadonlyMap<string, NoteStatus>
}

export type NotePredicate = (note: ListedNote) => boolean

/** Name comparison key: folded, without spaces, `_`, `-` or a leading `#`. */
export function nameKey(name: string): string {
  return foldText(name.trim().replace(/^#/, '')).replace(/[\s_-]+/g, '')
}

/**
 * Accepted `status:` values: each key (`on_hold`, `onhold`…) and its
 * label in every language (`"en pause"`, `"on hold"`).
 */
export function statusNames(
  labels: readonly Readonly<Record<NoteStatus, string>>[]
): Map<string, NoteStatus> {
  return new Map(
    noteStatuses.flatMap((status) => [
      [nameKey(status), status] as const,
      ...labels.map((names) => [nameKey(names[status]), status] as const),
    ])
  )
}

/** Comparison key of a path (`Work / Projects`), its empty steps dropped. */
function pathKey(path: string): string {
  return path.split('/').map(nameKey).filter(Boolean).join('/')
}

/**
 * Notebooks at a path (`Work/Projects`, issue #31): from the top level, or
 * failing that the end of longer paths (`Projects/2026`), unless the path
 * starts with `/`. Whole paths are compared, never cut into names: a name
 * that holds a `/` itself needs no escaping.
 */
function notebooksAtPath(path: string, notebooks: readonly Notebook[]): Notebook[] {
  const key = pathKey(path)
  if (key === '') return []
  const labels = notebookPathLabels(notebooks)
  const paths = notebooks.map((notebook) => ({ notebook, path: pathKey(labels.get(notebook.id) ?? '') }))
  const exact = paths.filter((item) => item.path === key)
  const found =
    exact.length > 0 || path.startsWith('/') ? exact : paths.filter((item) => item.path.endsWith(`/${key}`))
  return found.map((item) => item.notebook)
}

/**
 * Notebooks a `book:` value names: every one of that name, wherever it is,
 * and those at that path when the value holds a `/`.
 */
function namedNotebooks(value: string, notebooks: readonly Notebook[]): Notebook[] {
  const key = nameKey(value)
  const named = notebooks.filter((notebook) => nameKey(notebook.name) === key)
  return value.includes('/') ? [...named, ...notebooksAtPath(value, notebooks)] : named
}

function bookPredicate(value: string, sources: FilterSources): NotePredicate {
  const scope = new Set(
    namedNotebooks(value, sources.notebooks).flatMap((notebook) => [
      ...descendantIds(sources.notebooks, notebook.id),
    ])
  )
  return (note) => scope.has(note.notebook_id)
}

function tagPredicate(value: string, sources: FilterSources): NotePredicate {
  const key = nameKey(value)
  const ids = new Set(sources.tags.filter((tag) => nameKey(tag.name) === key).map((tag) => tag.id))
  return (note) => [...(sources.tagIdsByNote.get(note.id) ?? [])].some((id) => ids.has(id))
}

function statusPredicate(value: string, sources: FilterSources): NotePredicate {
  const status = sources.statusNames.get(nameKey(value))
  return (note) => note.status === status
}

const builders: Record<SearchFilter['kind'], (value: string, sources: FilterSources) => NotePredicate> = {
  book: bookPredicate,
  tag: tagPredicate,
  status: statusPredicate,
}

/**
 * One predicate per filter, negated ones inverted. An unknown name matches
 * no note (and so excludes none).
 */
export function filterPredicates(filters: readonly SearchFilter[], sources: FilterSources): NotePredicate[] {
  return filters.map((filter) => {
    const matches = builders[filter.kind](filter.value, sources)
    return filter.negated ? (note: ListedNote) => !matches(note) : matches
  })
}
