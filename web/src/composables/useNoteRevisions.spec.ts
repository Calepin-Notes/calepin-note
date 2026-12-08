import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ref } from 'vue'
import type { NoteRevision } from '@calepin/shared'
import { notesApi } from '@/api/notes'
import { ApiError } from '@/api/errors'
import { noteFixture } from '@/test/components'
import { startTestLibrary } from '@/test/library'
import { useLibraryStore } from '@/stores/library'
import { useSyncStore } from '@/stores/sync'
import { useNoteRevisions } from './useNoteRevisions'

function revision(id: string, body: string): NoteRevision {
  return {
    id,
    note_id: 'note-1',
    revision: Number(id),
    title: '',
    body,
    author: 'user',
    created_at: '2026-12-08T10:00:00.000Z',
  }
}

const history = [revision('3', 'now'), revision('2', 'before'), revision('1', '')]

beforeEach(async () => {
  vi.restoreAllMocks()
  await startTestLibrary()
})
afterEach(() => useLibraryStore().stop())

function setup() {
  return useNoteRevisions(ref(noteFixture({ title: '', body: 'now' })))
}

test('loads the revisions and selects the newest one that differs', async () => {
  vi.spyOn(notesApi, 'revisions').mockResolvedValue(history)
  const revisions = setup()

  await revisions.load()

  expect(revisions.state.value).toBe('ready')
  expect(revisions.revisions.value).toHaveLength(3)
  expect(revisions.selected.value?.id).toBe('2')
})

test('reports a note unknown to the server', async () => {
  vi.spyOn(notesApi, 'revisions').mockRejectedValue(new ApiError(404, 'E_NOTE_NOT_FOUND'))
  const revisions = setup()

  await revisions.load()

  expect(revisions.state.value).toBe('notOnServer')
})

test('reports a missing connection', async () => {
  vi.spyOn(notesApi, 'revisions').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const revisions = setup()

  await revisions.load()

  expect(revisions.state.value).toBe('offline')
})

test('saves and syncs before restoring, then syncs again and offers the undo', async () => {
  const calls: string[] = []
  vi.spyOn(useLibraryStore(), 'flushPending').mockImplementation(async () => void calls.push('flush'))
  vi.spyOn(useSyncStore(), 'syncNow').mockImplementation(async () => (calls.push('sync'), 'synced'))
  vi.spyOn(notesApi, 'revisions').mockImplementation(async () => (calls.push('list'), history))
  vi.spyOn(notesApi, 'restoreRevision').mockImplementation(async () => (calls.push('restore'), noteFixture()))
  const revisions = setup()

  await revisions.restore('2')

  expect(calls).toEqual(['flush', 'sync', 'list', 'restore', 'sync', 'list'])
  expect(notesApi.restoreRevision).toHaveBeenCalledWith('note-1', '2')
  expect(revisions.undoId.value).toBe('3')
  expect(revisions.notice.value).toBe('restored')
})

test('undoes a restore with the revision that was current before it', async () => {
  vi.spyOn(useSyncStore(), 'syncNow').mockResolvedValue('synced')
  vi.spyOn(notesApi, 'revisions').mockResolvedValue(history)
  vi.spyOn(notesApi, 'restoreRevision').mockResolvedValue(noteFixture())
  const revisions = setup()
  await revisions.restore('2')

  await revisions.undoRestore()

  expect(notesApi.restoreRevision).toHaveBeenLastCalledWith('note-1', '3')
  expect(revisions.undoId.value).toBeNull()
  expect(revisions.notice.value).toBe('undone')
})

test('does nothing to undo without a restore', async () => {
  const restore = vi.spyOn(notesApi, 'restoreRevision')
  const revisions = setup()

  await revisions.undoRestore()

  expect(restore).not.toHaveBeenCalled()
})

test('flags a failed restore and keeps the history usable', async () => {
  vi.spyOn(useSyncStore(), 'syncNow').mockResolvedValue('synced')
  vi.spyOn(notesApi, 'revisions').mockResolvedValue(history)
  vi.spyOn(notesApi, 'restoreRevision').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const revisions = setup()

  await revisions.restore('2')

  expect(revisions.failed.value).toBe(true)
  expect(revisions.busy.value).toBe(false)
  expect(revisions.undoId.value).toBeNull()
})
