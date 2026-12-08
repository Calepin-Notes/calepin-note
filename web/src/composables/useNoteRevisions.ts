import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import type { Note, NoteRevision, NoteRevisionSummary } from '@calepin/shared'
import { notesApi } from '@/api/notes'
import {
  historyProblemOf,
  pickDefaultRevision,
  restoreBlock,
  restoreProblemOf,
  undoTargetOf,
  type HistoryProblem,
  type RestoreProblem,
} from '@/helpers/note_revisions'
import { useLibraryStore } from '@/stores/library'
import { useSyncStore } from '@/stores/sync'

export type HistoryState = 'loading' | 'ready' | HistoryProblem
export type HistoryNotice = 'restored' | 'undone'

/** The restore that can be undone, while the note still holds it. */
interface UndoTarget {
  /** Revision holding the note as it was before the restore. */
  revisionId: string
  /** Revision of the note written by the restore. */
  restoredRevision: number
}

/**
 * Revision history of a note (SPEC §8.4): list from the server, selection,
 * restore and undo of the restore. The list holds summaries: bodies are
 * fetched when needed (diff, default selection) and kept for the session.
 *
 * A restore never runs over unpushed edits: the draft is saved, then a
 * sync cycle started after it must end `synced` with nothing left to push
 * for the note, else the restore is refused (`busy` / `network`). The
 * restored note returned by the server is stored at once (note and base).
 * « Undo » stays offered while the note still holds the restored revision.
 */
export function useNoteRevisions(note: Ref<Note>) {
  const library = useLibraryStore()
  const sync = useSyncStore()
  const revisions = shallowRef<NoteRevisionSummary[]>([])
  const details = new Map<string, NoteRevision>()
  /** The selected revision with its body, once fetched. */
  const detail = shallowRef<NoteRevision | null>(null)
  const detailFailed = ref(false)
  const state = ref<HistoryState>('loading')
  const selectedId = ref<string | null>(null)
  const busy = ref(false)
  const problem = ref<RestoreProblem | null>(null)
  const notice = ref<HistoryNotice | null>(null)
  const undo = ref<UndoTarget | null>(null)
  let request = 0
  let detailRequest = 0

  const selected = computed(() => (detail.value?.id === selectedId.value ? detail.value : null))
  const failed = computed(() => problem.value !== null)
  const canUndo = computed(() => undo.value !== null && undo.value.restoredRevision === note.value.revision)

  /** The user of the local session, sent so the server never answers for another account. */
  function expectedUser(): string {
    if (!library.userId) throw new Error('Library is not started')
    return library.userId
  }

  async function fetchRevision(revisionId: string): Promise<NoteRevision> {
    const known = details.get(revisionId)
    if (known) return known
    const revision = await notesApi.revision(note.value.id, revisionId, expectedUser())
    details.set(revisionId, revision)
    return revision
  }

  async function loadDetail(revisionId: string | null): Promise<void> {
    const current = (detailRequest += 1)
    detailFailed.value = false
    if (!revisionId) return
    try {
      const revision = await fetchRevision(revisionId)
      if (current === detailRequest) detail.value = revision
    } catch {
      if (current === detailRequest) detailFailed.value = true
    }
  }

  watch(selectedId, (id) => void loadDetail(id))

  /** Selects a revision; selecting the same one again retries a failed fetch. */
  function select(revisionId: string): void {
    if (selectedId.value === revisionId) void loadDetail(revisionId)
    selectedId.value = revisionId
  }

  async function load(): Promise<void> {
    const current = (request += 1)
    try {
      const list = await notesApi.revisions(note.value.id, expectedUser())
      if (current !== request) return
      revisions.value = list
      state.value = 'ready'
      if (list.some((revision) => revision.id === selectedId.value)) return
      const picked = await pickDefaultRevision(list, note.value, fetchRevision)
      if (current === request) selectedId.value = picked
    } catch (error) {
      if (current === request) state.value = historyProblemOf(error)
    }
  }

  /** Restores a revision once the note's edits are all on the server. */
  async function pushThenRestore(revisionId: string): Promise<UndoTarget | null> {
    const noteId = note.value.id
    await library.flushPending()
    const outcome = await sync.syncAfterWrites()
    const blocked = restoreBlock(outcome, sync.problem, await sync.pendingCountOfNote(noteId))
    if (blocked) throw blocked
    const before = await notesApi.revisions(noteId, expectedUser())
    const restored = await notesApi.restoreRevision(noteId, revisionId, expectedUser())
    await sync.adoptServerNote(restored)
    const previous = undoTargetOf(before, revisionId)
    return previous ? { revisionId: previous, restoredRevision: restored.revision } : null
  }

  async function run(work: () => Promise<HistoryNotice>): Promise<void> {
    busy.value = true
    problem.value = null
    notice.value = null
    try {
      notice.value = await work()
      await load()
    } catch (error) {
      problem.value = restoreProblemOf(error)
    } finally {
      busy.value = false
    }
  }

  function restore(revisionId: string): Promise<void> {
    return run(async () => {
      undo.value = await pushThenRestore(revisionId)
      return 'restored'
    })
  }

  function undoRestore(): Promise<void> {
    const target = canUndo.value ? undo.value : null
    if (!target) return Promise.resolve()
    return run(async () => {
      await pushThenRestore(target.revisionId)
      undo.value = null
      return 'undone'
    })
  }

  return {
    revisions,
    state,
    selectedId,
    selected,
    detailFailed,
    busy,
    failed,
    problem,
    notice,
    canUndo,
    load,
    select,
    restore,
    undoRestore,
  }
}
