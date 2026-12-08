import { expect, test } from 'vitest'
import { entityKey } from './outbox'
import { planPull } from './sync_pull'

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
  expect(planPull([], new Set())).toEqual({ records: new Map(), bases: [], skipped: 0 })
})
