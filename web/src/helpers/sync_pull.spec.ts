import { expect, test } from 'vitest'
import { entityKey } from './outbox'
import { activityCutoff, planPull } from './sync_pull'

const note = { id: 'n1', title: 'Server', revision: 2 }
const tag = { id: 't1', name: 'x', revision: 1 }
const pendingNote = { id: 'n2', title: 'Server', revision: 4 }

test('stores pulled versions by table and as bases', () => {
  const plan = planPull(
    [
      { entity: 'notes', data: note },
      { entity: 'tags', data: tag },
    ],
    new Set()
  )

  expect(plan.records.get('notes')).toEqual([note])
  expect(plan.records.get('tags')).toEqual([tag])
  expect(plan.bases).toEqual([
    { entity: 'notes', id: 'n1', record: note },
    { entity: 'tags', id: 't1', record: tag },
  ])
  expect(plan.skipped).toBe(0)
})

test('leaves entities with a pending local write untouched, base included', () => {
  const plan = planPull(
    [
      { entity: 'notes', data: note },
      { entity: 'notes', data: pendingNote },
    ],
    new Set([entityKey('notes', 'n2')])
  )

  expect(plan.records.get('notes')).toEqual([note])
  expect(plan.bases.map((base) => base.id)).toEqual(['n1'])
  expect(plan.skipped).toBe(1)
})

test('an empty page plans nothing', () => {
  expect(planPull([], new Set())).toEqual({
    records: new Map(),
    bases: [],
    skipped: 0,
    activity: [],
    attachments: [],
    removedAttachments: [],
    sharedNotes: [],
  })
})

const activity = {
  id: 'a1',
  user_id: 'u1',
  sync_seq: 9,
  token_id: 1,
  token_name: 'claude-code',
  tool: 'read_note',
  action: 'read',
  note_id: 'n1',
  created_at: '2026-12-09T10:00:00.000Z',
}

test('keeps agent activity apart: stored as is, never a base', () => {
  const plan = planPull(
    [
      { entity: 'agent_activity', data: activity },
      { entity: 'notes', data: note },
    ],
    new Set()
  )

  expect(plan.activity).toEqual([activity])
  expect(plan.bases.map((base) => base.entity)).toEqual(['notes'])
  expect([...plan.records.keys()]).toEqual(['notes'])
})

test('keeps 30 days of agent activity', () => {
  expect(activityCutoff(new Date('2026-12-31T00:00:00.000Z'))).toBe('2026-12-01T00:00:00.000Z')
})

const attachment = { id: 'f1', note_id: 'n1', filename: 'a.webp', deleted_at: null }

test('keeps pulled attachments apart as uploaded rows, never a base', () => {
  const plan = planPull([{ entity: 'attachments', data: attachment }], new Set())

  expect(plan.attachments).toEqual([{ ...attachment, upload_state: 'uploaded' }])
  expect(plan.bases).toEqual([])
  expect(plan.records.size).toBe(0)
  expect(plan.removedAttachments).toEqual([])
})

test('asks to drop the cached file of a deleted attachment', () => {
  const plan = planPull(
    [{ entity: 'attachments', data: { ...attachment, deleted_at: '2026-12-10T10:00:00.000Z' } }],
    new Set()
  )

  expect(plan.removedAttachments).toEqual(['f1'])
})

test('ignores an attachment whose deletion is still queued here', () => {
  const plan = planPull([{ entity: 'attachments', data: attachment }], new Set(), new Set(['f1']))

  expect(plan.attachments).toEqual([])
})

test('keeps the public links of notes as they come, revoked ones included', () => {
  const share = {
    id: 's1',
    user_id: 'u1',
    revision: 2,
    sync_seq: 12,
    created_at: '2026-12-10T10:00:00.000Z',
    updated_at: '2026-12-10T11:00:00.000Z',
    deleted_at: null,
    note_id: 'n1',
    public_slug: 'AAAAAAAAAAAAAAAAAAAAAA',
    revoked_at: '2026-12-10T11:00:00.000Z',
  }

  const plan = planPull([{ entity: 'shared_notes', data: share }], new Set())

  expect(plan.sharedNotes).toEqual([share])
  expect(plan.records.size).toBe(0)
  expect(plan.bases).toEqual([])
})
