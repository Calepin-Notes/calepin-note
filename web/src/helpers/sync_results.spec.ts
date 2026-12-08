import { expect, test } from 'vitest'
import { buildNote } from './entities'
import { buildMutation } from './outbox'
import { acceptedBase, acceptedRecord, rejectionSummary, serverBase } from './sync_results'

const now = '2026-12-08T00:00:00.000Z'
const note = buildNote({ userId: 'u', id: 'n1', now }, { notebookId: 'nb', title: 'Secret title', body: 'Secret' })
const accepted = { mutation_id: 'm1', status: 'accepted' as const, revision: 3, sync_seq: 42 }

test('an accepted push only updates revision and sync_seq of the local record', () => {
  const edited = { ...note, title: 'Edited meanwhile', revision: 2 }

  expect(acceptedRecord(edited, accepted)).toEqual({ ...edited, revision: 3, sync_seq: 42 })
})

test('the accepted payload becomes the base, with the new revision', () => {
  const payload = buildMutation('notes', { ...note, revision: 2 }, 'm1')

  expect(acceptedBase(payload, accepted)).toEqual({
    entity: 'notes',
    id: 'n1',
    record: { ...payload.data, id: 'n1', revision: 3, sync_seq: 42 },
  })
})

test('a server version is stored as a base under its id', () => {
  expect(serverBase('notes', { id: 'n1', revision: 5 })).toEqual({
    entity: 'notes',
    id: 'n1',
    record: { id: 'n1', revision: 5 },
  })
})

test('the rejection summary never contains note content', () => {
  const payload = buildMutation('notes', note, 'm1')
  const summary = rejectionSummary(payload, { mutation_id: 'm1', status: 'rejected', reason: 'invalid' })

  expect(summary).toEqual({ entity: 'notes', id: 'n1', op: 'upsert', reason: 'invalid' })
  expect(JSON.stringify(summary)).not.toContain('Secret')
})
