import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { SharedNote } from '@calepin/shared'
import { sharesApi } from '@/api/shares'
import { revokeStoredShare, storeSharedNote } from '@/db/shared_notes'
import { useLocalDatabase } from '@/db/session'
import { nowIso } from '@/helpers/clock'
import { ShareUnavailableError, activeSharesByNote } from '@/helpers/shared_notes'
import { useLibraryStore } from './library'
import { useSyncStore } from './sync'

/**
 * Public links of notes (SPEC §8.8). Their state is read from Dexie (rows
 * pulled from the server). Creating and revoking a link are online-only
 * requests, never queued in the outbox: the answer is stored at once so the
 * screen does not wait for the pull, which brings it to the other devices.
 */
export const useSharesStore = defineStore('shares', () => {
  const library = useLibraryStore()
  const sync = useSyncStore()
  /** Note whose share dialog is open (asked by the note's menu or the palette). */
  const dialogNoteId = ref<string | null>(null)
  /** Note id → its active link. */
  const activeByNote = computed(() => activeSharesByNote(library.sharedNotes))

  function activeOf(noteId: string): SharedNote | null {
    return activeByNote.value.get(noteId) ?? null
  }

  function isShared(noteId: string): boolean {
    return activeByNote.value.has(noteId)
  }

  function openDialog(noteId: string): void {
    dialogNoteId.value = noteId
  }

  function closeDialog(): void {
    dialogNoteId.value = null
  }

  /** The user of the local session, sent so the server never answers for another account. */
  function expectedUser(): string {
    if (!library.userId) throw new Error('Library is not started')
    return library.userId
  }

  /**
   * The note must be on the server before it gets a link: the open draft is
   * saved and a sync cycle runs first. Without the server, nothing is asked.
   */
  async function pushPendingEdits(): Promise<void> {
    await library.flushPending()
    await sync.syncAfterWrites()
    if (sync.problem === 'offline') throw new ShareUnavailableError('offline')
  }

  /** Creates the public link of a note (or gets the one it already has) and stores it. */
  async function create(noteId: string): Promise<SharedNote> {
    const user = expectedUser()
    await pushPendingEdits()
    const share = await sharesApi.create(noteId, user)
    await storeSharedNote(useLocalDatabase(), share)
    return share
  }

  /** Revokes the public link of a note; the stored row is marked at once. */
  async function revoke(noteId: string): Promise<void> {
    await sharesApi.revoke(noteId, expectedUser())
    await revokeStoredShare(useLocalDatabase(), noteId, nowIso())
    // The server's own row (its revision and date) replaces the local mark.
    void sync.syncNow().catch(() => undefined)
  }

  return { dialogNoteId, activeByNote, activeOf, isShared, openDialog, closeDialog, create, revoke }
})
