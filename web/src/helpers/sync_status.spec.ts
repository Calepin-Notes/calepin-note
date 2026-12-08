import { expect, test } from 'vitest'
import type { ConflictEntry } from '@/db/database'
import { buildNote } from './entities'
import { syncStateOf, unresolvedConflicts } from './sync_status'

const now = '2026-12-08T00:00:00.000Z'
const conflict = (id: string): ConflictEntry => ({ id, entity: 'notes', entity_id: 'n1', copy_id: `c-${id}`, created_at: now })
const copy = (id: string) => buildNote({ userId: 'u', id, now }, { notebookId: 'nb' })

test('a problem decides the state before pending writes', () => {
  expect(syncStateOf('offline', 3)).toBe('offline')
  expect(syncStateOf('auth', 0)).toBe('error')
  expect(syncStateOf('server', 2)).toBe('error')
})

test('without problem, pending writes make the state pending', () => {
  expect(syncStateOf(null, 2)).toBe('pending')
  expect(syncStateOf(null, 0)).toBe('synced')
})

test('a conflict whose copy is gone, deleted or trashed is resolved', () => {
  const entries = ['a', 'b', 'c', 'd'].map(conflict)
  const copies = [copy('c-a'), undefined, { ...copy('c-c'), deleted_at: now }, { ...copy('c-d'), trashed_at: now }]

  expect(unresolvedConflicts(entries, copies).map((entry) => entry.id)).toEqual(['a'])
})

test('no conflicts, nothing to show', () => {
  expect(unresolvedConflicts([], [])).toEqual([])
})
