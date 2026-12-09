import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { NoteRevision, NoteRevisionSummary } from '@calepin/shared'
import { notesApi } from '@/api/notes'
import { ApiError } from '@/api/errors'
import { buttonByText, cleanUpLibraryTest, mountWithStores, noteFixture } from '@/test/components'
import { eventually, startTestLibrary } from '@/test/library'
import { useSyncStore } from '@/stores/sync'
import { TEST_USER_ID } from '@/db/test_database'
import RevisionHistory from './RevisionHistory.vue'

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

const note = noteFixture({ title: '', body: 'now' })

/** The server's history: summaries in the list, bodies fetched one by one. */
function mockHistory(revisions: NoteRevision[]): void {
  vi.spyOn(notesApi, 'revisions').mockResolvedValue(revisions.map((entry) => summary(entry.id, entry.body)))
  vi.spyOn(notesApi, 'revision').mockImplementation(async (_noteId, revisionId) => {
    const found = revisions.find((entry) => entry.id === revisionId)
    if (!found) throw new ApiError(404, 'E_NOT_FOUND')
    return found
  })
}

beforeEach(async () => {
  vi.restoreAllMocks()
  await startTestLibrary()
})
afterEach(cleanUpLibraryTest)

test('says it is loading first', () => {
  vi.spyOn(notesApi, 'revisions').mockReturnValue(new Promise(() => undefined))

  const wrapper = mountWithStores(RevisionHistory, { note })

  expect(wrapper.text()).toContain('Loading the history…')
})

test('explains that the history needs a connection', async () => {
  vi.spyOn(notesApi, 'revisions').mockRejectedValue(new ApiError(0, 'E_NETWORK'))

  const wrapper = mountWithStores(RevisionHistory, { note })

  await eventually(() => expect(wrapper.text()).toContain('The revision history needs a connection.'))
})

test('explains that a note not synced yet has no history yet', async () => {
  vi.spyOn(notesApi, 'revisions').mockRejectedValue(new ApiError(404, 'E_NOTE_NOT_FOUND'))

  const wrapper = mountWithStores(RevisionHistory, { note })

  await eventually(() => expect(wrapper.text()).toContain('This note is not synced yet'))
})

test('shows other errors as errors', async () => {
  vi.spyOn(notesApi, 'revisions').mockRejectedValue(new ApiError(500, 'E_UNKNOWN'))

  const wrapper = mountWithStores(RevisionHistory, { note })

  await eventually(() => expect(wrapper.find('[role="alert"]').text()).toContain('could not be loaded'))
})

test('shows the diff of the selected revision and switches revisions', async () => {
  mockHistory([revision('2', 'now'), revision('1', 'before')])
  const wrapper = mountWithStores(RevisionHistory, { note })
  await eventually(() => expect(wrapper.find('[data-testid="revision-diff"]').exists()).toBe(true))

  expect(wrapper.get('[data-testid="revision-diff"]').text()).toContain('before')
  expect(buttonByText(wrapper, 'Restore this revision').attributes('disabled')).toBeUndefined()
  await wrapper.findAll('[data-testid="revision-list"] button')[0]?.trigger('click')

  expect(wrapper.text()).toContain('This revision is the same as the current note.')
  expect(buttonByText(wrapper, 'Restore this revision').attributes('disabled')).toBeDefined()
})

test('restores, announces it, then undoes the restore', async () => {
  vi.spyOn(useSyncStore(), 'syncAfterWrites').mockResolvedValue('synced')
  mockHistory([revision('2', 'now'), revision('1', 'before')])
  const restore = vi.spyOn(notesApi, 'restoreRevision').mockResolvedValue(note)
  const wrapper = mountWithStores(RevisionHistory, { note })
  await eventually(() => expect(wrapper.find('[data-testid="revision-diff"]').exists()).toBe(true))

  await buttonByText(wrapper, 'Restore this revision').trigger('click')
  await eventually(() =>
    expect(wrapper.get('[data-testid="history-notice"]').text()).toBe('Revision restored.')
  )
  await buttonByText(wrapper, 'Undo the restore').trigger('click')

  await eventually(() => expect(wrapper.get('[data-testid="history-notice"]').text()).toBe('Restore undone.'))
  expect(restore.mock.calls).toEqual([
    ['note-1', '1', TEST_USER_ID],
    ['note-1', '2', TEST_USER_ID],
  ])
})

test('says when a restore failed', async () => {
  vi.spyOn(useSyncStore(), 'syncAfterWrites').mockResolvedValue('synced')
  mockHistory([revision('2', 'now'), revision('1', 'before')])
  vi.spyOn(notesApi, 'restoreRevision').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const wrapper = mountWithStores(RevisionHistory, { note })
  await eventually(() => expect(wrapper.find('[data-testid="revision-diff"]').exists()).toBe(true))

  await buttonByText(wrapper, 'Restore this revision').trigger('click')

  await eventually(() => expect(wrapper.text()).toContain('The restore needs a connection.'))
})

test('says the sync is busy instead of restoring over edits not sent yet', async () => {
  vi.spyOn(useSyncStore(), 'syncAfterWrites').mockResolvedValue('busy')
  mockHistory([revision('2', 'now'), revision('1', 'before')])
  const restore = vi.spyOn(notesApi, 'restoreRevision')
  const wrapper = mountWithStores(RevisionHistory, { note })
  await eventually(() => expect(wrapper.find('[data-testid="revision-diff"]').exists()).toBe(true))

  await buttonByText(wrapper, 'Restore this revision').trigger('click')

  await eventually(() =>
    expect(wrapper.get('[data-testid="restore-problem"]').text()).toContain(
      'Sync is busy or has changes left to send'
    )
  )
  expect(restore).not.toHaveBeenCalled()
})

test('says a missing revision is gone from the server', async () => {
  vi.spyOn(useSyncStore(), 'syncAfterWrites').mockResolvedValue('synced')
  mockHistory([revision('2', 'now'), revision('1', 'before')])
  vi.spyOn(notesApi, 'restoreRevision').mockRejectedValue(new ApiError(404, 'E_NOTE_REVISION_NOT_FOUND'))
  const wrapper = mountWithStores(RevisionHistory, { note })
  await eventually(() => expect(wrapper.find('[data-testid="revision-diff"]').exists()).toBe(true))

  await buttonByText(wrapper, 'Restore this revision').trigger('click')

  await eventually(() => expect(wrapper.text()).toContain('no longer exists on the server'))
})

test('shows an error in the panel when a revision body cannot be loaded', async () => {
  mockHistory([revision('2', 'now'), revision('1', 'before')])
  vi.mocked(notesApi.revision).mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const wrapper = mountWithStores(RevisionHistory, { note })

  await eventually(() => expect(wrapper.text()).toContain('This revision could not be loaded.'))
  expect(wrapper.find('[data-testid="revision-diff"]').exists()).toBe(false)
})

test('hides the undo once the note changed after the restore', async () => {
  vi.spyOn(useSyncStore(), 'syncAfterWrites').mockResolvedValue('synced')
  mockHistory([revision('2', 'now'), revision('1', 'before')])
  vi.spyOn(notesApi, 'restoreRevision').mockResolvedValue(note)
  const wrapper = mountWithStores(RevisionHistory, { note })
  await eventually(() => expect(wrapper.find('[data-testid="revision-diff"]').exists()).toBe(true))
  await buttonByText(wrapper, 'Restore this revision').trigger('click')
  await eventually(() => expect(wrapper.text()).toContain('Undo the restore'))

  await wrapper.setProps({ note: { ...note, body: 'edited', revision: note.revision + 1 } })

  expect(wrapper.text()).not.toContain('Undo the restore')
})
