import { expect, test } from 'vitest'
import type { ConflictEntry, SyncFailureEntry } from '@/db/database'
import { buildNote, buildNoteTag, buildNotebook } from './entities'
import { describeFailures, isAnnouncedState, syncStateOf, unresolvedConflicts } from './sync_status'

const now = '2026-12-08T00:00:00.000Z'
const conflict = (id: string): ConflictEntry => ({
  id,
  entity: 'notes',
  entity_id: 'n1',
  copy_id: `c-${id}`,
  created_at: now,
})
const copy = (id: string) => buildNote({ userId: 'u', id, now }, { notebookId: 'nb' })

test('a problem decides the state before pending writes', () => {
  expect(syncStateOf('offline', 3)).toBe('offline')
  expect(syncStateOf('auth', 0)).toBe('error')
  expect(syncStateOf('server', 2)).toBe('error')
  expect(syncStateOf('account', 0)).toBe('error')
  expect(syncStateOf('local', 1)).toBe('error')
})

test('without problem, pending writes make the state pending', () => {
  expect(syncStateOf(null, 2)).toBe('pending')
  expect(syncStateOf(null, 0)).toBe('synced')
})

test('a conflict whose copy is gone, deleted or trashed is resolved', () => {
  const entries = ['a', 'b', 'c', 'd'].map(conflict)
  const copies = [
    copy('c-a'),
    undefined,
    { ...copy('c-c'), deleted_at: now },
    { ...copy('c-d'), trashed_at: now },
  ]

  expect(unresolvedConflicts(entries, copies).map((entry) => entry.id)).toEqual(['a'])
})

test('no conflicts, nothing to show', () => {
  expect(unresolvedConflicts([], [])).toEqual([])
})

test('describes not-synced entities by kind and name, skipping deleted or missing ones', () => {
  const failure = (entity: SyncFailureEntry['entity'], id: string): SyncFailureEntry => ({
    entity,
    id,
    reason: 'invalid',
    created_at: now,
  })
  const note = { ...copy('n1'), title: 'Plan' }
  const notebook = buildNotebook(
    { userId: 'u', id: 'nb', now },
    { name: 'Work', parentId: null, position: 1 }
  )
  const link = buildNoteTag({ userId: 'u', id: 'l1', now }, 'n1', 't1')
  const entries = [
    failure('notes', 'n1'),
    failure('notebooks', 'nb'),
    failure('note_tags', 'l1'),
    failure('tags', 'gone'),
  ]

  const items = describeFailures(entries, [note, notebook, link, undefined], new Map([['t1', 'urgent']]))

  expect(items.map((item) => [item.entity, item.name])).toEqual([
    ['notes', 'Plan'],
    ['notebooks', 'Work'],
    ['note_tags', 'urgent'],
  ])
  expect(describeFailures([failure('notes', 'n1')], [{ ...note, deleted_at: now }], new Map())).toEqual([])
})

test('only offline and error are announced', () => {
  expect(['synced', 'pending', 'offline', 'error'].map((state) => isAnnouncedState(state as never))).toEqual([
    false,
    false,
    true,
    true,
  ])
})
