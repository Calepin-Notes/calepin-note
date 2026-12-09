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
import { syncApi } from '@/api/sync'
import { buildNotebook } from '@/helpers/entities'
import { FakeSyncServer } from '@/test/fake_sync_server'
import { useNoteRevisions } from './useNoteRevisions'

function revision(id: string, body: string): NoteRevision {
  return {
    id,
    note_id: 'note-1',
    revision: Number(id),
    title: '',
    body,
    author: 'user',
    author_kind: 'user',
    created_at: '2026-12-08T10:00:00.000Z',
  }
}

function summary(id: string, body: string): NoteRevisionSummary {
  const { note_id, revision: number, title, author, author_kind, created_at } = revision(id, body)
  return {
    id,
    note_id,
    revision: number,
    title,
    author,
    author_kind,
    created_at,
    body_length: [...body].length,
  }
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

test('saves and syncs before restoring, stores the restored note and offers the undo', async () => {
  const calls: string[] = []
  const sync = useSyncStore()
  vi.spyOn(useLibraryStore(), 'flushPending').mockImplementation(async () => void calls.push('flush'))
  vi.spyOn(sync, 'syncAfterWrites').mockImplementation(async () => (calls.push('sync'), 'synced'))
  vi.spyOn(notesApi, 'revisions').mockImplementation(async () => (calls.push('list'), history))
  const restored = noteFixture({ body: 'before', revision: 4 })
  vi.spyOn(notesApi, 'restoreRevision').mockImplementation(async () => (calls.push('restore'), restored))
  const adopt = vi.spyOn(sync, 'adoptServerNote').mockImplementation(async () => (calls.push('adopt'), true))
  const note = ref(noteFixture({ title: '', body: 'now' }))
  const revisions = useNoteRevisions(note)

  await revisions.restore('2')
  note.value = restored

  expect(calls).toEqual(['flush', 'sync', 'list', 'restore', 'adopt', 'list'])
  expect(notesApi.restoreRevision).toHaveBeenCalledWith('note-1', '2', TEST_USER_ID)
  expect(adopt).toHaveBeenCalledWith(restored)
  expect(revisions.canUndo.value).toBe(true)
  expect(revisions.notice.value).toBe('restored')
})

/** A restore whose server call returns the note at `revision`, synced beforehand. */
function mockRestore(revision = 0) {
  vi.spyOn(useSyncStore(), 'syncAfterWrites').mockResolvedValue('synced')
  vi.spyOn(notesApi, 'revisions').mockResolvedValue(history)
  return vi.spyOn(notesApi, 'restoreRevision').mockResolvedValue(noteFixture({ revision }))
}

test('undoes a restore with the revision that was current before it', async () => {
  mockRestore()
  const revisions = setup()
  await revisions.restore('2')

  await revisions.undoRestore()

  expect(notesApi.restoreRevision).toHaveBeenLastCalledWith('note-1', '3', TEST_USER_ID)
  expect(revisions.canUndo.value).toBe(false)
  expect(revisions.notice.value).toBe('undone')
})

test('offers the undo only while the note still holds the restored revision', async () => {
  const restore = mockRestore(4)
  const note = ref(noteFixture({ title: '', body: 'now', revision: 3 }))
  const revisions = useNoteRevisions(note)
  await revisions.restore('2')
  note.value = noteFixture({ body: 'before', revision: 4 })
  expect(revisions.canUndo.value).toBe(true)

  note.value = noteFixture({ body: 'edited since', revision: 5 })
  await revisions.undoRestore()

  expect(revisions.canUndo.value).toBe(false)
  expect(restore).toHaveBeenCalledOnce()
})

test('does nothing to undo without a restore', async () => {
  const restore = vi.spyOn(notesApi, 'restoreRevision')
  const revisions = setup()

  await revisions.undoRestore()

  expect(restore).not.toHaveBeenCalled()
})

test('refuses to restore while sync is busy in another tab', async () => {
  vi.spyOn(useSyncStore(), 'syncAfterWrites').mockResolvedValue('busy')
  const restore = vi.spyOn(notesApi, 'restoreRevision')
  const revisions = setup()

  await revisions.restore('2')

  expect(restore).not.toHaveBeenCalled()
  expect(revisions.problem.value).toBe('busy')
  expect(revisions.busy.value).toBe(false)
})

test('refuses to restore when the sync before it failed', async () => {
  vi.spyOn(useSyncStore(), 'syncAfterWrites').mockResolvedValue('failed')
  const restore = vi.spyOn(notesApi, 'restoreRevision')
  const revisions = setup()

  await revisions.restore('2')

  expect(restore).not.toHaveBeenCalled()
  expect(revisions.problem.value).toBe('busy')
})

test('says the restore needs a connection when the sync before it could not reach the server', async () => {
  vi.spyOn(syncApi, 'pull').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  vi.spyOn(syncApi, 'push').mockResolvedValue({ results: [] })
  await useSyncStore().start(TEST_USER_ID)
  const restore = vi.spyOn(notesApi, 'restoreRevision')
  const revisions = setup()

  await revisions.restore('2')

  expect(restore).not.toHaveBeenCalled()
  expect(revisions.problem.value).toBe('network')
  await useSyncStore().stop()
})

test('does not restore on the answer of a cycle that was already running: its own cycle pushes the edit first', async () => {
  const server = new FakeSyncServer()
  const calls: string[] = []
  let open!: () => void
  const gate = new Promise<void>((resolve) => (open = resolve))
  vi.spyOn(syncApi, 'push').mockImplementation(async (mutations) => {
    calls.push(`push:${mutations.map((mutation) => mutation.id).join(',')}`)
    return structuredClone(server.push(mutations))
  })
  vi.spyOn(syncApi, 'pull').mockImplementation(async (since, limit) => {
    await gate
    return structuredClone(server.pull(since, limit))
  })
  vi.spyOn(notesApi, 'revisions').mockResolvedValue(history)
  vi.spyOn(notesApi, 'restoreRevision').mockImplementation(async () => (calls.push('restore'), noteFixture()))
  const library = useLibraryStore()
  const notebook = buildNotebook(library.newContext(), { name: 'Inbox', parentId: null, position: 1 })
  const edited = { ...noteFixture({ notebook_id: notebook.id, body: 'edited' }) }
  const sync = useSyncStore()
  await sync.start(TEST_USER_ID)
  await eventually(() => expect(sync.syncing).toBe(true))
  // The draft is saved by the flush, after the running cycle froze its (empty) batch.
  vi.spyOn(library, 'flushPending').mockImplementation(() =>
    library.transact((tx) =>
      tx.put([
        { entity: 'notebooks', record: notebook },
        { entity: 'notes', record: edited },
      ])
    )
  )
  const revisions = setup()

  const restoring = revisions.restore('2')
  open()
  await restoring

  expect(calls).toEqual([`push:${notebook.id},note-1`, 'restore'])
  expect(revisions.problem.value).toBeNull()
  await sync.stop()
})

test('refuses to restore while the note still has edits to push', async () => {
  vi.spyOn(useSyncStore(), 'syncAfterWrites').mockResolvedValue('synced')
  vi.spyOn(useSyncStore(), 'pendingCountOfNote').mockResolvedValue(1)
  const restore = vi.spyOn(notesApi, 'restoreRevision')
  const revisions = setup()

  await revisions.restore('2')

  expect(restore).not.toHaveBeenCalled()
  expect(revisions.problem.value).toBe('busy')
})

test('tells a network failure and a missing revision apart', async () => {
  mockRestore()
  vi.mocked(notesApi.restoreRevision).mockRejectedValueOnce(new ApiError(0, 'E_NETWORK'))
  const revisions = setup()

  await revisions.restore('2')
  expect(revisions.problem.value).toBe('network')
  expect(revisions.failed.value).toBe(true)

  vi.mocked(notesApi.restoreRevision).mockRejectedValueOnce(new ApiError(404, 'E_NOTE_REVISION_NOT_FOUND'))
  await revisions.restore('2')
  expect(revisions.problem.value).toBe('notFound')
  expect(revisions.canUndo.value).toBe(false)
})

test('flags a body that could not be fetched, and retries when selected again', async () => {
  vi.spyOn(notesApi, 'revisions').mockResolvedValue(history)
  const revisions = setup()
  await revisions.load()
  await eventually(() => expect(revisions.selected.value?.id).toBe('2'))
  vi.mocked(notesApi.revision).mockRejectedValueOnce(new ApiError(500, 'E_UNKNOWN'))

  revisions.select('1')
  await eventually(() => expect(revisions.detailFailed.value).toBe(true))
  revisions.select('1')

  await eventually(() => expect(revisions.selected.value?.id).toBe('1'))
  expect(revisions.detailFailed.value).toBe(false)
})
