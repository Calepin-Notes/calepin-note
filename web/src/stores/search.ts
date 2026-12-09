import { computed, markRaw, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { isBlankSearch, parseSearchQuery } from '@calepin/shared'
import { messages } from '@/locales'
import { highlightTerms, matchingNoteIds, targetsNotebooks } from '@/helpers/note_search'
import type { ListedNote } from '@/helpers/note_summary'
import { filterPredicates, statusNames } from '@/helpers/search_filters'
import { NoteSearchIndex } from '@/helpers/search_index'
import { createSearchIndexer } from '@/helpers/search_indexer'
import { matchSnippet } from '@/helpers/search_text'
import { useLibraryStore } from './library'
import { useTagsStore } from './tags'

/** `status:` accepts the keys and the labels of every language. */
const acceptedStatusNames = statusNames(Object.values(messages).map((locale) => locale.notes.status))

/**
 * Full-text search of the note list (SPEC §8.5). The query lives for the
 * session only: it survives opening notes and changing views, not a reload
 * or a sign-out. The navigation store narrows its list with `matchingIds`.
 */
export const useSearchStore = defineStore('search', () => {
  const library = useLibraryStore()
  const tags = useTagsStore()

  const query = ref('')
  /**
   * Set by `focusSearch` until the search field takes the focus: a field
   * mounted after the request (note list shown again) still takes it.
   */
  const focusPending = ref(false)
  const index = markRaw(new NoteSearchIndex())
  /** Bumped whenever the index changes, to recompute the results. */
  const indexVersion = ref(0)
  /** A search is waiting for the index to finish: its results would be partial. */
  const building = ref(false)
  const indexer = createSearchIndexer({
    index,
    notes: () => library.notes,
    read: (ids) => library.readNotes(ids),
    onChange: () => indexVersion.value++,
    onBuilding: (value) => {
      building.value = value
    },
  })

  const parsed = computed(() => parseSearchQuery(query.value))
  const active = computed(() => !isBlankSearch(parsed.value))
  const highlights = computed(() => highlightTerms(parsed.value))
  /** A positive `book:` replaces a notebook view's scope (see `targetsNotebooks`). */
  const replacesNotebookScope = computed(() => targetsNotebooks(parsed.value))

  const predicates = computed(() =>
    filterPredicates(parsed.value.filters, {
      notebooks: library.notebookRows,
      tags: tags.all,
      tagIdsByNote: tags.tagIdsByNote,
      statusNames: acceptedStatusNames,
    })
  )

  /**
   * Ids of the matching notes, or `null` when no search is active. While
   * the index is completed (bodies read from Dexie), the previous results
   * stay: they are never computed from a partial index.
   */
  let lastMatches: ReadonlySet<string> | null = null
  const matchingIds = computed<ReadonlySet<string> | null>(() => {
    void indexVersion.value
    if (building.value && active.value) return lastMatches
    if (!active.value) {
      lastMatches = null
      return null
    }
    lastMatches = matchingNoteIds({
      notes: library.notes,
      index,
      query: parsed.value,
      predicates: predicates.value,
    })
    return lastMatches
  })

  /**
   * The index follows the library: a large one (opening it, a big sync
   * pull) is indexed in idle time, a few changed notes at once, and a
   * search finishes the build at once, so its results are never partial.
   */
  watch(
    [() => library.notes, active],
    ([, isActive]) => void indexer.refresh(isActive),
    // Synchronous: a search started right after a change waits for the index.
    { immediate: true, flush: 'sync' }
  )
  // Another account: its own search, from an empty field. Its notes replace
  // the previous account's in the index (those are dropped with the library's).
  watch(
    () => library.userId,
    () => {
      indexer.stop()
      clear()
      focusPending.value = false
    }
  )

  /** Part of the body around the first match, for the result's preview. */
  function snippetOf(note: Pick<ListedNote, 'id'>): string | null {
    void indexVersion.value
    const folded = index.folded(note.id)
    const body = index.body(note.id)
    if (!active.value || !folded || body === undefined || highlights.value.body.length === 0) return null
    return matchSnippet(body, folded.body, highlights.value.body)
  }

  function clear(): void {
    query.value = ''
  }

  /** Asks the note list's search field to take the focus (shortcut, command palette). */
  function focusSearch(): void {
    focusPending.value = true
  }

  /** Called by the search field once it has the focus. */
  function focusTaken(): void {
    focusPending.value = false
  }

  return {
    query,
    focusPending,
    building,
    parsed,
    active,
    highlights,
    replacesNotebookScope,
    matchingIds,
    snippetOf,
    clear,
    focusSearch,
    focusTaken,
  }
})
