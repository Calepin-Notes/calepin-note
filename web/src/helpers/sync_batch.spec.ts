import { expect, test } from 'vitest'
import type { SyncedEntityBase } from '@calepin/shared'
import type { OutboxEntry } from '@/db/database'
import { buildNote, buildNoteTag, buildNotebook, buildTag } from './entities'
import { buildMutation, entityKey } from './outbox'
import {
  isPendingCreation,
  mutationBytes,
  orderGroups,
  groupEntries,
  prepareBatch,
  referencedKeys,
  type BatchInput,
  type BatchPlan,
} from './sync_batch'

const now = '2026-12-08T00:00:00.000Z'
const ctx = (id: string) => ({ userId: 'u', id, now })

function recordsOf(entries: [string, SyncedEntityBase][]): Map<string, SyncedEntityBase | null> {
  return new Map(entries)
}

function entry(seq: number, entity: OutboxEntry['entity'], id: string): OutboxEntry {
  return { seq, entity, id, mutation_id: `m${seq}` }
}

/** Plans with every record available, like the store does after loading. */
function plan(input: Partial<BatchInput> & Pick<BatchInput, 'entries'>): BatchPlan {
  const step = prepareBatch({ records: new Map(), limit: 100, maxBytes: Number.MAX_SAFE_INTEGER, ...input })
  if (!step.plan) throw new Error(`missing records: ${step.missing.join(', ')}`)
  return step.plan
}

const ids = (batch: BatchPlan) => batch.mutations.map((mutation) => mutation.id)

test('collapses the unfrozen entries of an entity into its first one, built from the current record', () => {
  const note = { ...buildNote(ctx('n1'), { notebookId: 'nb', title: 'Latest' }), revision: 4 }
  const records = recordsOf([[entityKey('notes', 'n1'), note]])

  const batch = plan({ entries: [entry(1, 'notes', 'n1'), entry(2, 'notes', 'n1')], records })

  expect(batch.mutations).toEqual([buildMutation('notes', note, 'm1')])
  expect(batch.mutations[0]).toMatchObject({ base_revision: 4, op: 'upsert', data: { title: 'Latest' } })
  expect(batch.freeze).toEqual([{ ...entry(1, 'notes', 'n1'), payload: batch.mutations[0], send_order: 0 }])
  expect(batch.drop).toEqual([2])
})

test('uses delete for a soft-deleted record already known to the server', () => {
  const note = { ...buildNote(ctx('n1'), { notebookId: 'nb' }), revision: 2, deleted_at: now }
  const records = recordsOf([[entityKey('notes', 'n1'), note]])

  expect(plan({ entries: [entry(1, 'notes', 'n1')], records }).mutations[0]?.op).toBe('delete')
})

test('re-sends a frozen payload as-is and keeps later entries for the next batch', () => {
  const note = { ...buildNote(ctx('n1'), { notebookId: 'nb', title: 'Newer' }), revision: 1 }
  const sent: typeof note = { ...note, title: 'Sent' }
  const frozen = buildMutation('notes', sent, 'm1')
  const entries = [{ ...entry(1, 'notes', 'n1'), payload: frozen, send_order: 0 }, entry(2, 'notes', 'n1')]

  const batch = plan({ entries })

  expect(batch).toEqual({ mutations: [frozen], freeze: [], drop: [] })
})

test('drops entries of a deleted entity that never reached the server', () => {
  const note = { ...buildNote(ctx('n1'), { notebookId: 'nb' }), deleted_at: now }
  const records = recordsOf([[entityKey('notes', 'n1'), note]])

  const batch = plan({ entries: [entry(1, 'notes', 'n1'), entry(2, 'notes', 'n1')], records })

  expect(batch).toEqual({ mutations: [], freeze: [], drop: [1, 2] })
})

test('drops entries whose record is missing', () => {
  const records = new Map([[entityKey('tags', 'gone'), null]])

  expect(plan({ entries: [entry(1, 'tags', 'gone')], records }).drop).toEqual([1])
})

test('creates referenced entities before what uses them: parent notebooks, notes, tags, then links', () => {
  const child = buildNotebook(ctx('child'), { name: 'C', parentId: 'parent', position: 1 })
  const parent = buildNotebook(ctx('parent'), { name: 'P', parentId: null, position: 1 })
  const note = buildNote(ctx('n1'), { notebookId: 'child' })
  const tag = buildTag(ctx('t1'), 'x', 'mint')
  const link = buildNoteTag(ctx('l1'), 'n1', 't1')
  const updated = { ...buildNote(ctx('old'), { notebookId: 'synced' }), revision: 3 }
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

  expect(ids(plan({ entries, records }))).toEqual(['old', 'parent', 'child', 'n1', 't1', 'l1'])
})

test('keeps a link deletion before the creation of the same note-tag pair (tag removed then added again)', () => {
  const removed = { ...buildNoteTag(ctx('l1'), 'n1', 't1'), revision: 1, deleted_at: now }
  const added = buildNoteTag(ctx('l2'), 'n1', 't1')
  const records = recordsOf([
    [entityKey('note_tags', 'l1'), removed],
    [entityKey('note_tags', 'l2'), added],
    [entityKey('notes', 'n1'), { ...buildNote(ctx('n1'), { notebookId: 'nb' }), revision: 1 }],
    [entityKey('tags', 't1'), { ...buildTag(ctx('t1'), 'x', 'mint'), revision: 1 }],
  ])

  const batch = plan({ entries: [entry(1, 'note_tags', 'l1'), entry(2, 'note_tags', 'l2')], records })

  expect(batch.mutations.map((mutation) => [mutation.id, mutation.op])).toEqual([
    ['l1', 'delete'],
    ['l2', 'upsert'],
  ])
})

test('keeps a tag deletion before a new tag of the same name and its links', () => {
  const deleted = { ...buildTag(ctx('t1'), 'x', 'mint'), revision: 2, deleted_at: now }
  const oldLink = { ...buildNoteTag(ctx('l1'), 'n1', 't1'), revision: 1, deleted_at: now }
  const fresh = buildTag(ctx('t2'), 'x', 'rose')
  const newLink = buildNoteTag(ctx('l2'), 'n1', 't2')
  const records = recordsOf([
    [entityKey('tags', 't1'), deleted],
    [entityKey('note_tags', 'l1'), oldLink],
    [entityKey('tags', 't2'), fresh],
    [entityKey('note_tags', 'l2'), newLink],
    [entityKey('notes', 'n1'), { ...buildNote(ctx('n1'), { notebookId: 'nb' }), revision: 1 }],
  ])
  const entries = [
    entry(1, 'tags', 't1'),
    entry(2, 'note_tags', 'l1'),
    entry(3, 'note_tags', 'l2'),
    entry(4, 'tags', 't2'),
  ]

  expect(ids(plan({ entries, records }))).toEqual(['t1', 'l1', 't2', 'l2'])
})

test('hoists a new notebook before an older note moved into it', () => {
  const note = { ...buildNote(ctx('n1'), { notebookId: 'new-nb' }), revision: 2 }
  const notebook = buildNotebook(ctx('new-nb'), { name: 'New', parentId: null, position: 1 })
  const records = recordsOf([
    [entityKey('notes', 'n1'), note],
    [entityKey('notebooks', 'new-nb'), notebook],
  ])

  expect(ids(plan({ entries: [entry(1, 'notes', 'n1'), entry(2, 'notebooks', 'new-nb')], records }))).toEqual(
    ['new-nb', 'n1']
  )
})

test('a notebook cycle among new notebooks does not loop', () => {
  const a = buildNotebook(ctx('a'), { name: 'A', parentId: 'b', position: 1 })
  const b = buildNotebook(ctx('b'), { name: 'B', parentId: 'a', position: 1 })
  const records = recordsOf([
    [entityKey('notebooks', 'a'), a],
    [entityKey('notebooks', 'b'), b],
  ])

  expect(ids(plan({ entries: [entry(1, 'notebooks', 'a'), entry(2, 'notebooks', 'b')], records }))).toEqual([
    'b',
    'a',
  ])
})

test('re-sends frozen payloads in their original order, not in outbox order', () => {
  const notebook = buildNotebook(ctx('nb'), { name: 'New', parentId: null, position: 1 })
  const note = { ...buildNote(ctx('n1'), { notebookId: 'nb' }), revision: 1 }
  const entries = [
    { ...entry(1, 'notes', 'n1'), payload: buildMutation('notes', note, 'm1'), send_order: 1 },
    { ...entry(2, 'notebooks', 'nb'), payload: buildMutation('notebooks', notebook, 'm2'), send_order: 0 },
  ]

  expect(ids(plan({ entries }))).toEqual(['nb', 'n1'])
})

test('numbers newly frozen entries after those already frozen', () => {
  const note = { ...buildNote(ctx('n1'), { notebookId: 'nb' }), revision: 1 }
  const tag = buildTag(ctx('t1'), 'x', 'mint')
  const entries = [
    { ...entry(1, 'notes', 'n1'), payload: buildMutation('notes', note, 'm1'), send_order: 4 },
    entry(2, 'tags', 't1'),
  ]

  const batch = plan({ entries, records: recordsOf([[entityKey('tags', 't1'), tag]]) })

  expect(ids(batch)).toEqual(['n1', 't1'])
  expect(batch.freeze.map((item) => item.send_order)).toEqual([5])
})

test('stops at the mutation limit, keeping the remaining entities for the next batch', () => {
  const notes = ['a', 'b', 'c'].map((id) => ({ ...buildNote(ctx(id), { notebookId: 'nb' }), revision: 1 }))
  const records = recordsOf(notes.map((note) => [entityKey('notes', note.id), note]))
  const entries = notes.map((note, index) => entry(index + 1, 'notes', note.id))

  const batch = plan({ entries, records, limit: 2 })

  expect(ids(batch)).toEqual(['a', 'b'])
  expect(batch.freeze.map((item) => item.seq)).toEqual([1, 2])
})

test('stops below the byte limit, but always takes one mutation', () => {
  const notes = ['a', 'b'].map((id) => ({
    ...buildNote(ctx(id), { notebookId: 'nb', body: 'x'.repeat(1000) }),
    revision: 1,
  }))
  const records = recordsOf(notes.map((note) => [entityKey('notes', note.id), note]))
  const entries = notes.map((note, index) => entry(index + 1, 'notes', note.id))

  expect(ids(plan({ entries, records, maxBytes: 1500 }))).toEqual(['a'])
  expect(ids(plan({ entries, records, maxBytes: 10 }))).toEqual(['a'])
})

test('asks for the records of the next groups and of the creations they reference', () => {
  const note = buildNote(ctx('n1'), { notebookId: 'nb' })
  const entries = [entry(1, 'notes', 'n1'), entry(2, 'notebooks', 'nb'), entry(3, 'tags', 't1')]

  expect(prepareBatch({ entries, records: new Map(), limit: 2, maxBytes: 1e9 })).toEqual({
    plan: null,
    missing: ['notes:n1', 'notebooks:nb'],
  })
  const step = prepareBatch({
    entries,
    records: recordsOf([[entityKey('notes', 'n1'), note]]),
    limit: 2,
    maxBytes: 1e9,
  })
  expect(step.missing).toEqual(['notebooks:nb', 'tags:t1'])
})

test('returns an empty plan for an empty outbox', () => {
  expect(plan({ entries: [] })).toEqual({ mutations: [], freeze: [], drop: [] })
})

test('lists the references of each entity', () => {
  expect(referencedKeys('note_tags', { note_id: 'n', tag_id: 't' })).toEqual(['notes:n', 'tags:t'])
  expect(referencedKeys('notebooks', { parent_id: null })).toEqual([])
  expect(referencedKeys('tags', { name: 'x' })).toEqual([])
})

test('a pending creation is a live record never accepted by the server', () => {
  const note = buildNote(ctx('n1'), { notebookId: 'nb' })

  expect(isPendingCreation(note)).toBe(true)
  expect(isPendingCreation({ ...note, revision: 1 })).toBe(false)
  expect(isPendingCreation({ ...note, deleted_at: now })).toBe(false)
  expect(isPendingCreation(null)).toBe(false)
})

test('orders frozen groups first, then the others by their first entry', () => {
  const frozen = {
    ...entry(3, 'tags', 't'),
    payload: buildMutation('tags', buildTag(ctx('t'), 'x', 'mint'), 'm3'),
  }

  const ordered = orderGroups(
    groupEntries([entry(1, 'notes', 'a'), entry(2, 'notes', 'b'), frozen, entry(4, 'notes', 'a')])
  )

  expect(ordered.map((group) => group.key)).toEqual(['tags:t', 'notes:a', 'notes:b'])
})

test('counts a mutation in bytes of UTF-8 JSON plus its separator', () => {
  const mutation = buildMutation('tags', buildTag(ctx('t'), 'é', 'mint'), 'm')

  expect(mutationBytes(mutation)).toBe(new TextEncoder().encode(JSON.stringify(mutation)).length + 1)
})
