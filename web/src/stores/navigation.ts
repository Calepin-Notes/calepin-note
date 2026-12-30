import { computed, ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import type { Note } from '@calepin/shared'
import { useStoredRef } from '@/composables/useStoredRef'
import {
  filterNotes,
  sortNotes,
  type FilterContext,
  type ListSort,
  type NoteView,
} from '@/helpers/note_filters'
import { descendantIds } from '@/helpers/notebook_tree'
import { keepMatches } from '@/helpers/note_search'
import type { NoteSummary } from '@/helpers/note_summary'
import { fallbackNotebookId, newNoteNotebookId, type PlacementContext } from '@/helpers/note_placement'
import { parseIdList, parseOptionalId, parseSortMode, preferenceKey } from '@/helpers/preferences'
import { useLibraryStore } from './library'
import { useNotebooksStore } from './notebooks'
import { useNotesStore } from './notes'
import { useSearchStore } from './search'
import { useSyncStore } from './sync'
import { useTagsStore } from './tags'

/**
 * What the user is looking at: current view, open note, checked notes, sort
 * order, workspace and expanded notebooks (the last three are remembered).
 */
export const useNavigationStore = defineStore('navigation', () => {
  const library = useLibraryStore()
  const notebooks = useNotebooksStore()
  const notes = useNotesStore()
  const tags = useTagsStore()
  const sync = useSyncStore()
  const search = useSearchStore()

  const view = ref<NoteView>({ kind: 'all' })
  const openNoteId = ref<string | null>(null)
  /**
   * Counts the user's requests to open a note or a view (the same one
   * again included): the phone layout moves to the editor or the list on
   * each (SPEC §8.1).
   */
  const noteRequests = ref(0)
  const viewRequests = ref(0)
  const checkedIds = ref<Set<string>>(new Set())
  /** Phone: the list shows its checkboxes, and a tap checks a note instead of opening it. */
  const selecting = ref(false)
  const sortMode = useStoredRef(() => preferenceKey(library.userId, 'notes.sort'), parseSortMode)
  const workspaceId = useStoredRef(
    () => preferenceKey(library.userId, 'notebooks.workspace'),
    parseOptionalId
  )
  const expandedIds = useStoredRef(() => preferenceKey(library.userId, 'notebooks.expanded'), parseIdList)

  /**
   * Notebooks of the active workspace. Deleted subnotebooks are included so
   * that their trashed notes still show in the workspace's trash.
   */
  const workspaceScope = computed(() =>
    workspaceId.value && notebooks.byId.has(workspaceId.value)
      ? descendantIds(library.notebookRows, workspaceId.value)
      : null
  )

  const placement = computed<PlacementContext>(() => ({
    defaultNotebookId: notebooks.defaultNotebook?.id ?? null,
    workspaceId: workspaceScope.value ? workspaceId.value : null,
    workspaceScope: workspaceScope.value,
  }))

  /** Notebook of a note created from the current view (`null`: none). */
  const newNoteNotebook = computed(() => newNoteNotebookId(view.value, placement.value))

  /** Notebook of restored notes whose own notebook is gone. */
  const restoreNotebook = computed(() => fallbackNotebookId(placement.value))

  function isExpanded(id: string): boolean {
    return expandedIds.value.includes(id)
  }

  /**
   * Notebooks a notebook view covers: a collapsed notebook also lists the
   * notes of its subnotebooks (SPEC §8.4).
   */
  function scopeOf(id: string): Set<string> {
    return isExpanded(id) ? new Set([id]) : descendantIds(notebooks.all, id)
  }

  const filterContext = computed<FilterContext>(() => ({
    notebookScope: view.value.kind === 'notebook' ? scopeOf(view.value.id) : new Set(),
    tagsByNote: tags.tagIdsByNote,
    workspaceScope: workspaceScope.value,
    conflictCopyIds: new Set(sync.conflictByCopyId.keys()),
  }))

  /**
   * View whose notes are searched: a `book:` qualifier picks the notebooks
   * itself, so a notebook view then searches every note (SPEC §8.5).
   */
  const searchedView = computed<NoteView>(() =>
    search.replacesNotebookScope && view.value.kind === 'notebook' ? { kind: 'all' } : view.value
  )

  /**
   * Order of the list as the sort menu shows it: relevance only lasts while
   * a search looks for some text, then the remembered order is back.
   */
  const listSort = computed<ListSort>({
    get: () => (search.byRelevance && search.rankable ? 'relevance' : sortMode.value),
    set: (mode) => {
      search.byRelevance = mode === 'relevance'
      if (mode !== 'relevance') sortMode.value = mode
    },
  })

  /** Notes of the view, narrowed by the active search; the sort order stays the user's, or relevance. */
  const visibleNotes = computed<NoteSummary[]>(() =>
    sortNotes(
      keepMatches(filterNotes(notes.all, searchedView.value, filterContext.value), search.matchingIds),
      sortMode.value,
      search.scores
    )
  )

  /** Notes of the workspace (or all live notes), for sidebar counts. */
  const workspaceNotes = computed(() => filterNotes(notes.all, { kind: 'all' }, filterContext.value))

  /** Unresolved conflict copies of the workspace, for the sidebar count. */
  const conflictNotes = computed(() => filterNotes(notes.all, { kind: 'conflicts' }, filterContext.value))

  /** Trashed notes of the workspace (or all of them), for the trash count and emptying. */
  const trashNotes = computed(() => filterNotes(notes.all, { kind: 'trash' }, filterContext.value))

  /** The list mixes several notebooks: show each note's path. */
  const showsPaths = computed(() => new Set(visibleNotes.value.map((note) => note.notebook_id)).size > 1)

  /**
   * The open note, body included, from its own live query: it changes only
   * when that note does, while the list holds summaries (SPEC §12). Opening
   * another note keeps the previous one until the new one is read, so the
   * editor is never torn down in between; `null` when it is gone.
   */
  const openNote = shallowRef<Note | null>(null)
  /**
   * The open note once it is read: `null` while another one opens (and
   * `openNote` still holds the previous one). What combines the body with
   * `openNoteId` (palette headings and tasks) reads this one.
   */
  const currentNote = computed(() => (openNote.value?.id === openNoteId.value ? openNote.value : null))
  let stopObserving: (() => void) | null = null
  /** The new note opened before its row could be read: a missing row does not mean it is gone. */
  let unwrittenId: string | null = null
  watch(
    [openNoteId, () => library.ready],
    ([id, ready]) => {
      stopObserving?.()
      stopObserving = null
      if (!id || !ready) {
        openNote.value = null
        return
      }
      stopObserving = library.observeNote(id, (row) => {
        if (!row && id === unwrittenId) return
        unwrittenId = null
        openNote.value = row && row.deleted_at === null ? row : null
      })
    },
    { immediate: true, flush: 'sync' }
  )

  function applyView(next: NoteView): void {
    view.value = next
    setSelecting(false)
  }

  /** Shows a view the user chose. */
  function show(next: NoteView): void {
    applyView(next)
    viewRequests.value += 1
  }

  /** Opens a note the user chose. */
  function open(id: string): void {
    openNoteId.value = id
    noteRequests.value += 1
  }

  /**
   * Opens a new note while it is being written (`stored`): it takes the
   * previous one's place at once, so nothing typed from now on reaches the
   * latter (issue #409). A note that could not be written gives its place back.
   */
  function openNew(note: Note, stored: Promise<void>): void {
    const previousId = openNoteId.value
    unwrittenId = note.id
    open(note.id)
    openNote.value = note
    stored.catch(() => {
      if (openNoteId.value === note.id) openNoteId.value = previousId
    })
  }

  /**
   * Forgets the session's view state (at logout); remembered preferences
   * stay under the user's own keys.
   */
  function reset(): void {
    view.value = { kind: 'all' }
    openNoteId.value = null
    setSelecting(false)
  }

  function toggleExpanded(id: string): void {
    expandedIds.value = isExpanded(id)
      ? expandedIds.value.filter((item) => item !== id)
      : [...expandedIds.value, id]
  }

  function enterWorkspace(id: string): void {
    workspaceId.value = id
    applyView({ kind: 'notebook', id })
  }

  function leaveWorkspace(): void {
    workspaceId.value = null
    applyView({ kind: 'all' })
  }

  function toggleChecked(id: string): void {
    const next = new Set(checkedIds.value)
    if (!next.delete(id)) next.add(id)
    checkedIds.value = next
  }

  /** Enters or leaves the selection mode of a phone; either way, nothing is checked. */
  function setSelecting(active: boolean): void {
    selecting.value = active
    checkedIds.value = new Set()
  }

  function setAllChecked(checked: boolean): void {
    checkedIds.value = checked ? new Set(visibleNotes.value.map((note) => note.id)) : new Set()
  }

  /**
   * Drops references to notes or notebooks that no longer exist or left the view.
   */
  watch(visibleNotes, (list) => {
    const visible = new Set(list.map((note) => note.id))
    const kept = [...checkedIds.value].filter((id) => visible.has(id))
    if (kept.length !== checkedIds.value.size) checkedIds.value = new Set(kept)
  })
  watch(
    () => notebooks.byId,
    (byId) => {
      if (view.value.kind === 'notebook' && !byId.has(view.value.id)) applyView({ kind: 'all' })
      if (workspaceId.value && !byId.has(workspaceId.value) && byId.size > 0) workspaceId.value = null
    }
  )

  return {
    view,
    openNoteId,
    openNote,
    currentNote,
    noteRequests,
    viewRequests,
    checkedIds,
    selecting,
    sortMode,
    listSort,
    workspaceId,
    workspaceScope,
    expandedIds,
    visibleNotes,
    workspaceNotes,
    trashNotes,
    conflictNotes,
    newNoteNotebook,
    restoreNotebook,
    showsPaths,
    isExpanded,
    scopeOf,
    show,
    open,
    openNew,
    reset,
    toggleExpanded,
    enterWorkspace,
    leaveWorkspace,
    toggleChecked,
    setSelecting,
    setAllChecked,
  }
})
