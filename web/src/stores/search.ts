import { computed, markRaw, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { isBlankSearch, parseSearchQuery, type Note } from '@calepin/shared'
import { messages } from '@/locales'
import { highlightTerms, matchingNoteIds, targetsNotebooks } from '@/helpers/note_search'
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
  const indexer = createSearchIndexer({
    index,
    notes: () => library.notes,
    onChange: () => indexVersion.value++,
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

  /** Ids of the matching notes, or `null` when no search is active. */
  const matchingIds = computed<ReadonlySet<string> | null>(() => {
    void indexVersion.value
    if (!active.value) return null
    return matchingNoteIds({
      notes: library.notes,
      index,
      query: parsed.value,
      predicates: predicates.value,
    })
  })

  /**
   * The index follows the library: a large one (opening it, a big sync
   * pull) is indexed in idle time, a few changed notes at once, and a
   * search finishes the build at once, so its results are never partial.
   */
  watch(
    [() => library.notes, active],
    ([, isActive]) => indexer.refresh(isActive),
    // Synchronous: results read right after a change never see a stale index.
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
  function snippetOf(note: Note): string | null {
    void indexVersion.value
    const folded = index.folded(note.id)
    if (!active.value || !folded || highlights.value.body.length === 0) return null
    return matchSnippet(note.body, folded.body, highlights.value.body)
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
