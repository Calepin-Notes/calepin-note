import { expect, test } from 'vitest'
import { buildMutation } from './outbox'
import { buildNotebook } from './entities'

const notebook = buildNotebook(
  { userId: 'u', id: 'b', now: '2026-12-08T00:00:00.000Z' },
  { name: 'A', parentId: null, position: 1 }
)

test('an alive record becomes an upsert with its known revision', () => {
  expect(buildMutation('notebooks', { ...notebook, revision: 3 }, 'm1')).toMatchObject({
    mutation_id: 'm1',
    entity: 'notebooks',
    op: 'upsert',
    id: 'b',
    base_revision: 3,
  })
})

test('a soft-deleted record becomes a delete', () => {
  expect(buildMutation('notebooks', { ...notebook, deleted_at: '2026-12-09T00:00:00.000Z' }, 'm2').op).toBe(
    'delete'
  )
})
