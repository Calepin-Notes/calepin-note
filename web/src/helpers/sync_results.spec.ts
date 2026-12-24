import { describe, expect, test } from 'vitest'
import { buildNote, buildNoteTag, buildTag } from './entities'
import { buildMutation } from './outbox'
import {
  acceptedBase,
  acceptedRecord,
  mutationKey,
  rejectionAction,
  rejectionSummary,
  serverBase,
} from './sync_results'

const now = '2026-12-08T00:00:00.000Z'
const note = buildNote(
  { userId: 'u', id: 'n1', now },
  { notebookId: 'nb', title: 'Secret title', body: 'Secret' }
)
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

describe('rejectionAction', () => {
  const tag = buildTag({ userId: 'u', id: 't1', now }, 'x', 'mint')
  const link = buildNoteTag({ userId: 'u', id: 'l1', now }, 'n1', 't1')
  const rejected = (reason: 'invalid' | 'duplicate' | 'not_found', server?: Record<string, unknown>) => ({
    mutation_id: 'm1',
    status: 'rejected' as const,
    reason,
    ...(server ? { server } : {}),
  })
  const input = { deferred: new Set<string>(), duplicateIsBeingFreed: false }

  test('merges a new tag into the live server tag of the same name', () => {
    const payload = buildMutation('tags', tag, 'm1')

    expect(rejectionAction({ ...input, payload, result: rejected('duplicate', { id: 't9' }) })).toBe(
      'merge_tag'
    )
  })

  test('adopts the live server link duplicating a new link', () => {
    const payload = buildMutation('note_tags', link, 'm1')

    expect(rejectionAction({ ...input, payload, result: rejected('duplicate', { id: 'l9' }) })).toBe(
      'adopt_link'
    )
  })

  test('defers a duplicate whose existing entity is being deleted locally', () => {
    const payload = buildMutation('tags', tag, 'm1')

    expect(
      rejectionAction({
        ...input,
        duplicateIsBeingFreed: true,
        payload,
        result: rejected('duplicate', { id: 't9' }),
      })
    ).toBe('defer')
  })

  test('defers a rename to a name about to be freed', () => {
    const payload = buildMutation('tags', { ...tag, revision: 3 }, 'm1')

    expect(
      rejectionAction({
        ...input,
        duplicateIsBeingFreed: true,
        payload,
        result: rejected('duplicate', { id: 't9' }),
      })
    ).toBe('defer')
  })

  test('defers a mutation that references an entity deferred in the same push', () => {
    const payload = buildMutation('note_tags', link, 'm1')

    expect(
      rejectionAction({ ...input, deferred: new Set(['tags:t1']), payload, result: rejected('invalid') })
    ).toBe('defer')
  })

  test('restores the server version of a refused change to an existing entity', () => {
    const payload = buildMutation('tags', { ...tag, revision: 2 }, 'm1')

    expect(rejectionAction({ ...input, payload, result: rejected('invalid', { id: 't1' }) })).toBe(
      'restore_server'
    )
  })

  test('marks a refused creation, and a duplicate rename, as failed', () => {
    expect(
      rejectionAction({ ...input, payload: buildMutation('tags', tag, 'm1'), result: rejected('invalid') })
    ).toBe('mark_failed')
    const rename = buildMutation('tags', { ...tag, revision: 3 }, 'm1')
    expect(rejectionAction({ ...input, payload: rename, result: rejected('duplicate', { id: 't9' }) })).toBe(
      'mark_failed'
    )
    expect(rejectionAction({ ...input, payload: rename, result: rejected('not_found') })).toBe('mark_failed')
  })
})

test('keys a mutation by entity and id', () => {
  expect(mutationKey({ entity: 'notes', id: 'n1' })).toBe('notes:n1')
})
