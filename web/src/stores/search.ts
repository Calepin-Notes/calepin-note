import { computed, markRaw, ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import { isBlankSearch, parseSearchQuery, type Note } from '@calepin/shared'
import { messages } from '@/locales'
import { highlightTerms, matchingNoteIds, targetsNotebooks } from '@/helpers/note_search'
import { filterPredicates, statusNames } from '@/helpers/search_filters'
import { NoteSearchIndex } from '@/helpers/search_index'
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
  /** Bumped by `focusSearch`; the search field watches it. */
  const focusRequests = ref(0)
  const index = shallowRef(markRaw(new NoteSearchIndex()))
  /** Bumped whenever the index changes, to recompute the results. */
  const indexVersion = ref(0)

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
      index: index.value,
      query: parsed.value,
      predicates: predicates.value,
    })
  })

  /**
   * The index is built at the first search of the session (not at start-up:
   * a large library takes a moment to index), then follows every change.
   */
  watch(
    [() => library.notes, active],
    ([notes, isActive]) => {
      if (!isActive && index.value.size === 0) return
      if (index.value.update(notes)) indexVersion.value++
    },
    // Synchronous: results read right after a change never see a stale index.
    { immediate: true, flush: 'sync' }
  )
  // Another account: its own search, from an empty field.
  watch(
    () => library.userId,
    () => clear()
  )

  /** Part of the body around the first match, for the result's preview. */
  function snippetOf(note: Note): string | null {
    const folded = index.value.folded(note.id)
    if (!active.value || !folded || highlights.value.body.length === 0) return null
    return matchSnippet(note.body, folded.body, highlights.value.body)
  }

  function clear(): void {
    query.value = ''
  }

  /** Asks the note list's search field to take the focus (shortcut, command palette). */
  function focusSearch(): void {
    focusRequests.value++
  }

  return {
    query,
    focusRequests,
    parsed,
    active,
    highlights,
    replacesNotebookScope,
    matchingIds,
    snippetOf,
    clear,
    focusSearch,
  }
})
