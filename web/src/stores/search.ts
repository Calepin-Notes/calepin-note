import { computed, markRaw, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { isBlankSearch, parseSearchQuery } from '@calepin/shared'
import { messages } from '@/locales'
import {
  highlightTerms,
  isRankable,
  matchingNoteIds,
  relevanceScores,
  searchQueryKey,
  targetsNotebooks,
} from '@/helpers/note_search'
import type { ListedNote } from '@/helpers/note_summary'
import { filterPredicates, statusNames } from '@/helpers/search_filters'
import { NoteSearchIndex } from '@/helpers/search_index'
import { createSearchIndexer } from '@/helpers/search_indexer'
import { containsPhrase, matchSnippet } from '@/helpers/search_text'
import { useLibraryStore } from './library'
import { useTagsStore } from './tags'

/** Results held for one query (see `complete`). */
interface HeldMatches {
  key: string
  ids: ReadonlySet<string>
  /** Relevance of the notes, when the list is sorted by it. */
  scores: ReadonlyMap<string, number> | null
}

const noMatches: ReadonlySet<string> = new Set()

/** `status:` accepts the keys and the labels of every language. */
export const acceptedStatusNames = statusNames(Object.values(messages).map((locale) => locale.notes.status))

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
   * The user sorts results by relevance. Kept for the session, like the
   * query, and without effect outside a search: the remembered order of the
   * list never changes (SPEC §8.5).
   */
  const byRelevance = ref(false)
  /**
   * Set by `focusSearch` until the search field takes the focus: a field
   * mounted after the request (note list shown again) still takes it.
   */
  const focusPending = ref(false)
  const index = markRaw(new NoteSearchIndex())
  /** Bumped whenever the index changes, to recompute the results. */
  const indexVersion = ref(0)
  /**
   * A search is waiting for the index to finish (or for a failed read to be
   * retried): its results would be partial.
   */
  const building = ref(false)
  const indexer = createSearchIndexer({
    index,
    notes: () => library.notes,
    read: (ids) => library.readNotes(ids),
    onChange: () => indexVersion.value++,
    onBuilding: (value) => {
      building.value = value
    },
    // Reads that keep failing: the database no longer works, say so.
    onFailure: () => library.reportFailure(),
  })

  const parsed = computed(() => parseSearchQuery(query.value))
  const active = computed(() => !isBlankSearch(parsed.value))
  /** The search looks for some text: its results can be sorted by relevance. */
  const rankable = computed(() => isRankable(parsed.value))
  const highlights = computed(() => highlightTerms(parsed.value))
  /** Phrases looked for in the bodies, as typed. */
  const bodyPhrases = computed(() =>
    parsed.value.terms
      .filter((term) => term.phrase && !term.negated && term.field !== 'title')
      .map((term) => term.text)
  )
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

  const queryKey = computed(() => searchQueryKey(parsed.value))

  /**
   * Latest results computed from a complete index, with the query they
   * belong to. While the index is completed (bodies read from Dexie), they
   * are held: results are never computed from a partial index.
   */
  const complete = computed<HeldMatches | null>((previous) => {
    void indexVersion.value
    if (!active.value) return null
    if (building.value) return previous ?? null
    const ids = matchingNoteIds({
      notes: library.notes,
      index,
      query: parsed.value,
      predicates: predicates.value,
    })
    const scores = byRelevance.value ? relevanceScores(parsed.value, index) : null
    return { key: queryKey.value, ids, scores }
  })

  /**
   * The active search waits for the index: no results of its own yet (a
   * first search, or a query changed during a build). The list says so
   * rather than showing every note, or the results of another query.
   */
  const pending = computed(() => active.value && complete.value?.key !== queryKey.value)

  /** Ids of the matching notes (none while `pending`), or `null` when no search is active. */
  const matchingIds = computed<ReadonlySet<string> | null>(() => {
    if (!active.value) return null
    if (pending.value || !complete.value) return noMatches
    return complete.value.ids
  })

  /** Relevance of the listed notes, or `null` when the list keeps the user's order. */
  const scores = computed(() =>
    byRelevance.value && rankable.value && !pending.value ? (complete.value?.scores ?? null) : null
  )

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
      byRelevance.value = false
      focusPending.value = false
    }
  )

  /** Part of the body around the first match, for the result's preview. */
  function snippetOf(note: Pick<ListedNote, 'id'>): string | null {
    void indexVersion.value
    const folded = index.folded(note.id)
    const body = index.body(note.id)
    if (!active.value || !folded || body === undefined || highlights.value.body.length === 0) return null
    const { body: terms } = highlights.value
    // A phrase cut by bold or a link: shown as it reads, so that it is marked whole.
    const cut = bodyPhrases.value.some((phrase) => !containsPhrase(folded.body.folded, phrase))
    const plain = cut ? index.plain(note.id) : null
    const plainSnippet = plain && matchSnippet(plain.text, plain.folded, terms)
    return plainSnippet ?? matchSnippet(body, folded.body, terms)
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
    byRelevance,
    rankable,
    scores,
    focusPending,
    building,
    pending,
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
