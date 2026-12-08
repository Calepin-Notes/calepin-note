import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import type { Note, NoteRevision, NoteRevisionSummary } from '@calepin/shared'
import { notesApi } from '@/api/notes'
import {
  defaultRevisionId,
  historyProblemOf,
  undoTargetOf,
  type HistoryProblem,
} from '@/helpers/note_revisions'
import { useLibraryStore } from '@/stores/library'
import { useSyncStore } from '@/stores/sync'

export type HistoryState = 'loading' | 'ready' | HistoryProblem
export type HistoryNotice = 'restored' | 'undone'

/**
 * Revision history of a note (SPEC §8.4): list from the server, selection,
 * restore and undo of the restore. A restore first saves the draft and
 * pushes pending edits, so the server restores over the latest version;
 * a sync then brings the restored note into the local database. The list
 * holds summaries: the selected revision's body is fetched for the diff.
 */
export function useNoteRevisions(note: Ref<Note>) {
  const library = useLibraryStore()
  const sync = useSyncStore()
  const revisions = shallowRef<NoteRevisionSummary[]>([])
  /** The selected revision with its body, once fetched. */
  const detail = shallowRef<NoteRevision | null>(null)
  const state = ref<HistoryState>('loading')
  const selectedId = ref<string | null>(null)
  const busy = ref(false)
  const failed = ref(false)
  const notice = ref<HistoryNotice | null>(null)
  /** Revision that undoes the last restore (the note as it was before). */
  const undoId = ref<string | null>(null)
  let request = 0
  let detailRequest = 0

  const selected = computed(() => (detail.value?.id === selectedId.value ? detail.value : null))

  /** The user of the local session, sent so the server never answers for another account. */
  function expectedUser(): string {
    if (!library.userId) throw new Error('Library is not started')
    return library.userId
  }

  async function loadDetail(revisionId: string | null): Promise<void> {
    const current = (detailRequest += 1)
    if (!revisionId) return
    try {
      const revision = await notesApi.revision(note.value.id, revisionId, expectedUser())
      if (current === detailRequest) detail.value = revision
    } catch {
      // No diff without the body; the list stays usable.
    }
  }

  watch(selectedId, (id) => void loadDetail(id))

  async function load(): Promise<void> {
    const current = (request += 1)
    try {
      const list = await notesApi.revisions(note.value.id, expectedUser())
      if (current !== request) return
      revisions.value = list
      state.value = 'ready'
      if (!list.some((revision) => revision.id === selectedId.value)) {
        selectedId.value = defaultRevisionId(list, note.value)
      }
    } catch (error) {
      if (current === request) state.value = historyProblemOf(error)
    }
  }

  /** Restores a revision; resolves to the revision that undoes it. */
  async function pushThenRestore(revisionId: string): Promise<string | null> {
    const noteId = note.value.id
    await library.flushPending()
    await sync.syncNow()
    const before = await notesApi.revisions(noteId, expectedUser())
    await notesApi.restoreRevision(noteId, revisionId, expectedUser())
    await sync.syncNow()
    return undoTargetOf(before, revisionId)
  }

  async function run(work: () => Promise<HistoryNotice>): Promise<void> {
    busy.value = true
    failed.value = false
    notice.value = null
    try {
      notice.value = await work()
      await load()
    } catch {
      failed.value = true
    } finally {
      busy.value = false
    }
  }

  function restore(revisionId: string): Promise<void> {
    return run(async () => {
      undoId.value = await pushThenRestore(revisionId)
      return 'restored'
    })
  }

  function undoRestore(): Promise<void> {
    const target = undoId.value
    if (!target) return Promise.resolve()
    return run(async () => {
      await pushThenRestore(target)
      undoId.value = null
      return 'undone'
    })
  }

  return { revisions, state, selectedId, selected, busy, failed, notice, undoId, load, restore, undoRestore }
}
