import type { NoteStatus } from '@calepin/shared'
import type { ListedNote } from './note_summary'

export type NoteView =
  | { kind: 'all' }
  | { kind: 'notebook'; id: string }
  | { kind: 'tag'; id: string }
  | { kind: 'status'; status: NoteStatus }
  | { kind: 'trash' }
  | { kind: 'conflicts' }

export const sortModes = ['updated', 'created', 'title'] as const
export type SortMode = (typeof sortModes)[number]
/** What the sort menu offers: relevance only makes sense during a search. */
export type ListSort = SortMode | 'relevance'

export interface FilterContext {
  /** Notebook ids a notebook view covers (itself, plus descendants when collapsed). */
  notebookScope: ReadonlySet<string>
  /** Tag ids of each note. */
  tagsByNote: ReadonlyMap<string, ReadonlySet<string>>
  /** Workspace: only notes of these notebooks are visible. */
  workspaceScope: ReadonlySet<string> | null
  /** Conflict copies still to resolve (SPEC §6). */
  conflictCopyIds: ReadonlySet<string>
}

type Matcher = (note: ListedNote, view: NoteView, context: FilterContext) => boolean

const matchers: Record<NoteView['kind'], Matcher> = {
  all: () => true,
  trash: () => true,
  notebook: (note, _view, context) => context.notebookScope.has(note.notebook_id),
  tag: (note, view, context) =>
    view.kind === 'tag' && (context.tagsByNote.get(note.id)?.has(view.id) ?? false),
  status: (note, view) => view.kind === 'status' && note.status === view.status,
  conflicts: (note, _view, context) => context.conflictCopyIds.has(note.id),
}

/**
 * Notes visible in a view: trashed notes only appear in the trash, deleted
 * ones never.
 */
export function filterNotes<T extends ListedNote>(
  notes: readonly T[],
  view: NoteView,
  context: FilterContext
): T[] {
  const inTrashView = view.kind === 'trash'
  return notes.filter(
    (note) =>
      note.deleted_at === null &&
      (note.trashed_at !== null) === inTrashView &&
      (context.workspaceScope === null || context.workspaceScope.has(note.notebook_id)) &&
      matchers[view.kind](note, view, context)
  )
}

const comparators: Record<SortMode, (a: ListedNote, b: ListedNote) => number> = {
  updated: (a, b) => b.updated_at.localeCompare(a.updated_at),
  created: (a, b) => b.created_at.localeCompare(a.created_at),
  title: (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }),
}

/**
 * Pinned notes first, then the chosen order. With `scores` (search sorted by
 * relevance), the best score comes first and the order settles the ties.
 */
export function sortNotes<T extends ListedNote>(
  notes: readonly T[],
  mode: SortMode,
  scores: ReadonlyMap<string, number> | null = null
): T[] {
  const scoreOf = (note: T) => scores?.get(note.id) ?? 0
  return notes.toSorted(
    (a, b) => Number(b.pinned) - Number(a.pinned) || scoreOf(b) - scoreOf(a) || comparators[mode](a, b)
  )
}

/**
 * Number of live (not trashed) notes per notebook.
 */
export function countByNotebook(notes: readonly ListedNote[]): Map<string, number> {
  const live = notes.filter((note) => note.deleted_at === null && note.trashed_at === null)
  return new Map([...Map.groupBy(live, (note) => note.notebook_id)].map(([id, group]) => [id, group.length]))
}

/**
 * Sum of counts over a set of notebooks.
 */
export function countInScope(counts: ReadonlyMap<string, number>, scope: ReadonlySet<string>): number {
  return [...scope].reduce((sum, id) => sum + (counts.get(id) ?? 0), 0)
}

/**
 * Whether new notes can be created from a view: not from the trash, nor
 * from the conflicts (a new note would never show there).
 */
export function allowsNewNotes(view: NoteView): boolean {
  return view.kind !== 'trash' && view.kind !== 'conflicts'
}

/**
 * Whether two views are the same (for the active sidebar entry).
 */
export function sameView(a: NoteView, b: NoteView): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}
