import { parseSearchQuery, type Note } from '@calepin/shared'
import type { SearchInput } from './local_api_input'
import { matchingNoteIds } from './note_search'
import { filterPredicates, nameKey, type FilterSources, type NotePredicate } from './search_filters'
import { NoteSearchIndex } from './search_index'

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

/**
 * The notes matching `input`, newest first, `input.limit` at most.
 * `notes` are the live notes with their bodies; trashed ones are left out.
 */
export function searchLocalNotes(notes: readonly Note[], input: SearchInput, sources: FilterSources): Note[] {
  const live = notes.filter((note) => note.trashed_at === null && note.deleted_at === null)
  const query = parseSearchQuery(input.query ?? '')
  const index = new NoteSearchIndex()
  index.put(live)
  const ids = matchingNoteIds({
    notes: live,
    index,
    query,
    predicates: [...filterPredicates(query.filters, sources), ...parameterPredicates(input, sources)],
  })
  return live
    .filter((note) => ids.has(note.id))
    .toSorted((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, input.limit)
}
