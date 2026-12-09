import { expect, test } from 'vitest'
import type { Note } from '@calepin/shared'
import { buildNote, buildNoteTag, buildNotebook } from './entities'
import { planConflict, sameNoteContent, type ConflictInput } from './sync_conflicts'

const now = '2026-12-08T10:00:00.000Z'
const later = '2026-12-08T11:00:00.000Z'
const base: Note = {
  ...buildNote({ userId: 'u', id: 'n1', now }, { notebookId: 'nb', title: 'Plan', body: 'a\nb\nc' }),
  revision: 1,
  sync_seq: 10,
}

function input(local: Note, server: Note, overrides: Partial<ConflictInput> = {}): ConflictInput {
  let counter = 0
  return {
    entity: 'notes',
    local,
    server,
    base: { ...base },
    localLinks: [],
    now: later,
    newId: () => `new-${++counter}`,
    copyTitle: (title) => `${title} (conflict)`,
    ...overrides,
  }
}

test('merges edits of different fields without a copy, on the server revision', () => {
  const local = { ...base, title: 'Local title', updated_at: later }
  const server = { ...base, body: 'a\nb\nc\nd', revision: 2, sync_seq: 11 }

  const plan = planConflict(input(local, server))

  expect(plan.copy).toBeNull()
  expect(plan.repush).toBe(true)
  expect(plan.record).toMatchObject({ title: 'Local title', body: 'a\nb\nc\nd', revision: 2, sync_seq: 11 })
})

test('merges body edits on different lines without a copy', () => {
  const local = { ...base, body: 'A\nb\nc' }
  const server = { ...base, body: 'a\nb\nC', revision: 2 }

  const plan = planConflict(input(local, server))

  expect(plan.copy).toBeNull()
  expect((plan.record as Note).body).toBe('A\nb\nC')
})

test('does not push again when the merge equals the server version', () => {
  const local = { ...base, title: 'Same' }
  const server = { ...base, title: 'Same', revision: 2 }

  expect(planConflict(input(local, server)).repush).toBe(false)
})

test('keeps the server version and copies the local one, with its tags, when the same lines changed', () => {
  const local = { ...base, body: 'a\nlocal\nc', pinned: true }
  const server = { ...base, body: 'a\nserver\nc', revision: 2 }
  const link = buildNoteTag({ userId: 'u', id: 'l1', now }, 'n1', 't1')

  const plan = planConflict(input(local, server, { localLinks: [link] }))

  expect(plan.record).toEqual(server)
  expect(plan.repush).toBe(false)
  expect(plan.copy?.note).toMatchObject({
    id: 'new-1',
    title: 'Plan (conflict)',
    body: 'a\nlocal\nc',
    notebook_id: 'nb',
    pinned: true,
    revision: 0,
  })
  expect(plan.copy?.links).toMatchObject([{ id: 'new-2', note_id: 'new-1', tag_id: 't1', revision: 0 }])
  expect(plan.copy?.conflict).toEqual({
    id: 'new-3',
    entity: 'notes',
    entity_id: 'n1',
    copy_id: 'new-1',
    created_at: later,
  })
})

test('treats any body difference as a conflict without a base', () => {
  const local = { ...base, body: 'local' }
  const server = { ...base, body: 'server', revision: 2 }

  expect(planConflict(input(local, server, { base: null })).copy).not.toBeNull()
})

test('restores an entity deleted on the server and modified locally', () => {
  const local = { ...base, body: 'edited', trashed_at: now }
  const server = { ...base, deleted_at: later, revision: 2, sync_seq: 12 }

  const plan = planConflict(input(local, server))

  expect(plan).toEqual({
    record: { ...local, deleted_at: null, revision: 2, sync_seq: 12 },
    repush: true,
    copy: null,
  })
})

test('takes the server version when the local side deleted a modified entity', () => {
  const local = { ...base, deleted_at: later }
  const server = { ...base, body: 'edited', revision: 2 }

  expect(planConflict(input(local, server))).toEqual({ record: server, repush: false, copy: null })
})

test('last write wins for other entities: the local version goes again on the server revision', () => {
  const local = {
    ...buildNotebook({ userId: 'u', id: 'b', now }, { name: 'Local', parentId: null, position: 1 }),
    revision: 1,
  }
  const server = { ...local, name: 'Server', revision: 3, sync_seq: 30 }

  const plan = planConflict(input(local as never, server as never, { entity: 'notebooks' }))

  expect(plan).toEqual({ record: { ...local, revision: 3, sync_seq: 30 }, repush: true, copy: null })
})

test('compares notes on their user fields only', () => {
  expect(sameNoteContent(base, { ...base, revision: 9, updated_at: later })).toBe(true)
  expect(sameNoteContent(base, { ...base, status: 'active' })).toBe(false)
})

test('a conflict copy is never marked as written by an agent (#18)', () => {
  // The copy holds the user's own local version: the agent's change is on
  // the server version, which keeps its mark.
  const local = { ...base, body: 'a\nlocal\nc', agent_unread: true }
  const server = { ...base, body: 'a\nagent\nc', revision: 2, agent_unread: true }

  const plan = planConflict(input(local, server))

  expect(plan.copy?.note.agent_unread).toBe(false)
  expect(plan.record).toMatchObject({ agent_unread: true })
})
