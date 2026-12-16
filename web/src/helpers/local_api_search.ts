import { parseSearchQuery, type Note } from '@calepin/shared'
import type { SearchInput } from './local_api_input'
import type { ListedNote } from './note_summary'
import { matchingNoteIds } from './note_search'
import { filterPredicates, nameKey, type FilterSources, type NotePredicate } from './search_filters'
import type { NoteSearchIndex } from './search_index'

/**
 * Search of the local HTTP server (`GET /v1/notes`, SPEC §8.10): the app's
 * own search syntax (SPEC §8.5: accents ignored, quotes, `-`, `or`,
 * `book:`, `tag:`, `status:`) over the local notes, narrowed by the
 * parameters of `search_notes`. Newest first.
 */

/** Ids of the entities a parameter names: by id, or by name (case and accents ignored). */
function namedIds(items: readonly { id: string; name: string }[], reference: string): Set<string> {
  const key = nameKey(reference)
  return new Set(
    items.filter((item) => item.id === reference || nameKey(item.name) === key).map((item) => item.id)
  )
}

/** Predicates of the `notebook`, `tag` and `status` parameters. */
export function parameterPredicates(input: SearchInput, sources: FilterSources): NotePredicate[] {
  const predicates: NotePredicate[] = []
  if (input.notebook !== undefined) {
    const notebooks = namedIds(sources.notebooks, input.notebook)
    predicates.push((note) => notebooks.has(note.notebook_id))
  }
  if (input.tag !== undefined) {
    const tags = namedIds(sources.tags, input.tag)
    predicates.push((note) => [...(sources.tagIdsByNote.get(note.id) ?? [])].some((id) => tags.has(id)))
  }
  if (input.status !== undefined) {
    const { status } = input
    predicates.push((note) => note.status === status)
  }
  return predicates
}

/** The notes of `notes` the server searches: neither trashed nor deleted. */
export function searchableNotes<T extends ListedNote>(notes: readonly T[]): T[] {
  return notes.filter((note) => note.trashed_at === null && note.deleted_at === null)
}

/**
 * Brings `index` to `notes` (from `searchableNotes`): drops the notes gone,
 * reads and indexes only those added or changed since the last search, so
 * a script that searches in a loop does not re-read the whole library.
 */
export async function refreshLocalIndex(
  index: NoteSearchIndex,
  notes: readonly ListedNote[],
  read: (ids: readonly string[]) => Promise<Note[]>
): Promise<void> {
  index.prune(notes)
  const stale = index.staleIds(notes)
  if (stale.length > 0) index.put(await read(stale))
}

/**
 * The notes matching `input`, newest first, `input.limit` at most.
 * `notes` come from `searchableNotes`, `index` is up to date with them
 * (`refreshLocalIndex`).
 */
export function searchLocalNotes<T extends ListedNote>(
  notes: readonly T[],
  index: NoteSearchIndex,
  input: SearchInput,
  sources: FilterSources
): T[] {
  const query = parseSearchQuery(input.query ?? '')
  const ids = matchingNoteIds({
    notes,
    index,
    query,
    predicates: [...filterPredicates(query.filters, sources), ...parameterPredicates(input, sources)],
  })
  return notes
    .filter((note) => ids.has(note.id))
    .toSorted((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, input.limit)
}
