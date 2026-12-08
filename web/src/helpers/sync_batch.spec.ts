import { expect, test } from 'vitest'
import type { SyncedEntityBase } from '@calepin/shared'
import type { OutboxEntry } from '@/db/database'
import { buildNote, buildNoteTag, buildNotebook, buildTag } from './entities'
import { buildMutation, entityKey } from './outbox'
import { creationDepth, prepareBatch, takeWithinLimit } from './sync_batch'

const now = '2026-12-08T00:00:00.000Z'
const ctx = (id: string) => ({ userId: 'u', id, now })

function recordsOf(entries: [string, SyncedEntityBase][]): Map<string, SyncedEntityBase> {
  return new Map(entries)
}

function entry(seq: number, entity: OutboxEntry['entity'], id: string): OutboxEntry {
  return { seq, entity, id, mutation_id: `m${seq}` }
}

test('collapses the unfrozen entries of an entity into its first one, built from the current record', () => {
  const note = { ...buildNote(ctx('n1'), { notebookId: 'nb', title: 'Latest' }), revision: 4 }
  const records = recordsOf([[entityKey('notes', 'n1'), note]])

  const plan = prepareBatch({ entries: [entry(1, 'notes', 'n1'), entry(2, 'notes', 'n1')], records, limit: 100 })

  expect(plan.mutations).toEqual([buildMutation('notes', note, 'm1')])
  expect(plan.mutations[0]).toMatchObject({ base_revision: 4, op: 'upsert', data: { title: 'Latest' } })
  expect(plan.freeze).toEqual([{ ...entry(1, 'notes', 'n1'), payload: plan.mutations[0] }])
  expect(plan.drop).toEqual([2])
})

test('uses delete for a soft-deleted record already known to the server', () => {
  const note = { ...buildNote(ctx('n1'), { notebookId: 'nb' }), revision: 2, deleted_at: now }
  const records = recordsOf([[entityKey('notes', 'n1'), note]])

  const plan = prepareBatch({ entries: [entry(1, 'notes', 'n1')], records, limit: 100 })

  expect(plan.mutations[0]?.op).toBe('delete')
})

test('re-sends a frozen payload as-is and keeps later entries for the next batch', () => {
  const note = { ...buildNote(ctx('n1'), { notebookId: 'nb', title: 'Newer' }), revision: 1 }
  const sent: typeof note = { ...note, title: 'Sent' }
  const frozen = buildMutation('notes', sent, 'm1')
  const records = recordsOf([[entityKey('notes', 'n1'), note]])
  const entries = [{ ...entry(1, 'notes', 'n1'), payload: frozen }, entry(2, 'notes', 'n1')]

  const plan = prepareBatch({ entries, records, limit: 100 })

  expect(plan.mutations).toEqual([frozen])
  expect(plan.freeze).toEqual([])
  expect(plan.drop).toEqual([])
})

test('drops entries of a deleted entity that never reached the server', () => {
  const note = { ...buildNote(ctx('n1'), { notebookId: 'nb' }), deleted_at: now }
  const records = recordsOf([[entityKey('notes', 'n1'), note]])

  const plan = prepareBatch({ entries: [entry(1, 'notes', 'n1'), entry(2, 'notes', 'n1')], records, limit: 100 })

  expect(plan).toEqual({ mutations: [], freeze: [], drop: [1, 2] })
})

test('drops entries whose record is missing', () => {
  const plan = prepareBatch({ entries: [entry(1, 'tags', 'gone')], records: new Map(), limit: 100 })

  expect(plan.drop).toEqual([1])
})

test('creates referenced entities first: parent notebooks, tags, notes, then links', () => {
  const child = { ...buildNotebook(ctx('child'), { name: 'C', parentId: 'parent', position: 1 }) }
  const parent = buildNotebook(ctx('parent'), { name: 'P', parentId: null, position: 1 })
  const note = buildNote(ctx('n1'), { notebookId: 'child' })
  const tag = buildTag(ctx('t1'), 'x', 'mint')
  const link = buildNoteTag(ctx('l1'), 'n1', 't1')
  const updated = { ...buildNote(ctx('old'), { notebookId: 'child' }), revision: 3 }
  const records = recordsOf([
    [entityKey('note_tags', 'l1'), link],
    [entityKey('notes', 'n1'), note],
    [entityKey('notes', 'old'), updated],
    [entityKey('tags', 't1'), tag],
    [entityKey('notebooks', 'child'), child],
    [entityKey('notebooks', 'parent'), parent],
  ])
  const entries = [
    entry(1, 'notes', 'old'),
    entry(2, 'note_tags', 'l1'),
    entry(3, 'notes', 'n1'),
    entry(4, 'tags', 't1'),
    entry(5, 'notebooks', 'child'),
    entry(6, 'notebooks', 'parent'),
  ]

  const plan = prepareBatch({ entries, records, limit: 100 })

  expect(plan.mutations.map((mutation) => mutation.id)).toEqual(['parent', 'child', 't1', 'n1', 'l1', 'old'])
})

test('sends frozen payloads before anything else', () => {
  const tag = buildTag(ctx('t1'), 'x', 'mint')
  const note = { ...buildNote(ctx('n1'), { notebookId: 'nb' }), revision: 1 }
  const frozen = buildMutation('notes', note, 'm2')
  const records = recordsOf([
    [entityKey('tags', 't1'), tag],
    [entityKey('notes', 'n1'), note],
  ])

  const plan = prepareBatch({
    entries: [entry(1, 'tags', 't1'), { ...entry(2, 'notes', 'n1'), payload: frozen }],
    records,
    limit: 100,
  })

  expect(plan.mutations.map((mutation) => mutation.id)).toEqual(['n1', 't1'])
})

test('stops at the limit, keeping the remaining entities for the next batch', () => {
  const notes = ['a', 'b', 'c'].map((id) => ({ ...buildNote(ctx(id), { notebookId: 'nb' }), revision: 1 }))
  const records = recordsOf(notes.map((note) => [entityKey('notes', note.id), note]))
  const entries = notes.map((note, index) => entry(index + 1, 'notes', note.id))

  const plan = prepareBatch({ entries, records, limit: 2 })

  expect(plan.mutations.map((mutation) => mutation.id)).toEqual(['a', 'b'])
  expect(plan.freeze.map((item) => item.seq)).toEqual([1, 2])
})

test('returns an empty plan for an empty outbox', () => {
  expect(prepareBatch({ entries: [], records: new Map(), limit: 100 })).toEqual({
    mutations: [],
    freeze: [],
    drop: [],
  })
})

test('creation depth only counts new ancestors and survives cycles', () => {
  const a = buildNotebook(ctx('a'), { name: 'A', parentId: 'b', position: 1 })
  const b = buildNotebook(ctx('b'), { name: 'B', parentId: 'a', position: 1 })
  const synced = { ...buildNotebook(ctx('s'), { name: 'S', parentId: null, position: 1 }), revision: 2 }
  const c = buildNotebook(ctx('c'), { name: 'C', parentId: 's', position: 1 })
  const records = recordsOf([
    [entityKey('notebooks', 'a'), a],
    [entityKey('notebooks', 'b'), b],
    [entityKey('notebooks', 's'), synced],
  ])

  expect(creationDepth(a, records)).toBe(2)
  expect(creationDepth(c, records)).toBe(0)
  expect(creationDepth(undefined, records)).toBe(0)
})

test('takes whole plans in order until the limit is reached', () => {
  const plan = (count: number) => ({ mutations: Array(count).fill(null), freeze: [], drop: [] })

  expect(takeWithinLimit([plan(1), plan(2), plan(1)], 3)).toHaveLength(2)
})
