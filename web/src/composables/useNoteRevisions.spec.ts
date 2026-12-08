import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ref } from 'vue'
import type { NoteRevision, NoteRevisionSummary } from '@calepin/shared'
import { notesApi } from '@/api/notes'
import { ApiError } from '@/api/errors'
import { noteFixture } from '@/test/components'
import { eventually, startTestLibrary } from '@/test/library'
import { TEST_USER_ID } from '@/db/test_database'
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

function summary(id: string, body: string): NoteRevisionSummary {
  const { note_id, revision: number, title, author, created_at } = revision(id, body)
  return { id, note_id, revision: number, title, author, created_at, body_length: [...body].length }
}

const full = [revision('3', 'now'), revision('2', 'before'), revision('1', '')]
const history = full.map((entry) => summary(entry.id, entry.body))

beforeEach(async () => {
  vi.restoreAllMocks()
  vi.spyOn(notesApi, 'revision').mockImplementation(async (_noteId, revisionId) => {
    const found = full.find((entry) => entry.id === revisionId)
    if (!found) throw new ApiError(404, 'E_NOT_FOUND')
    return found
  })
  await startTestLibrary()
})
afterEach(() => useLibraryStore().stop())

function setup() {
  return useNoteRevisions(ref(noteFixture({ title: '', body: 'now' })))
}

test('loads the revisions, selects the newest one that differs and fetches its body', async () => {
  vi.spyOn(notesApi, 'revisions').mockResolvedValue(history)
  const revisions = setup()

  await revisions.load()

  expect(revisions.state.value).toBe('ready')
  expect(revisions.revisions.value).toHaveLength(3)
  expect(revisions.selectedId.value).toBe('2')
  await eventually(() => expect(revisions.selected.value?.body).toBe('before'))
  expect(notesApi.revision).toHaveBeenCalledWith('note-1', '2', TEST_USER_ID)
})

test('sends the user of the local session with every history request', async () => {
  const list = vi.spyOn(notesApi, 'revisions').mockResolvedValue([])
  const revisions = setup()

  await revisions.load()

  expect(list).toHaveBeenCalledWith('note-1', TEST_USER_ID)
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
  expect(notesApi.restoreRevision).toHaveBeenCalledWith('note-1', '2', TEST_USER_ID)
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

  expect(notesApi.restoreRevision).toHaveBeenLastCalledWith('note-1', '3', TEST_USER_ID)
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
