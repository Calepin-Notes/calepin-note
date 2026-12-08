import { test } from '@japa/runner'
import { decideMutation } from '#helpers/sync_decision'

test.group('helpers / sync_decision', () => {
  test('creates a missing entity pushed as new', ({ assert }) => {
    assert.equal(decideMutation({ current: null, baseRevision: 0, idTaken: false }), 'create')
    assert.equal(decideMutation({ current: null, baseRevision: null, idTaken: false }), 'create')
  })

  test('a missing entity with a base revision is not found', ({ assert }) => {
    assert.equal(decideMutation({ current: null, baseRevision: 3, idTaken: false }), 'not_found')
  })

  test('an id owned by someone else is not found, even as new', ({ assert }) => {
    assert.equal(decideMutation({ current: null, baseRevision: 0, idTaken: true }), 'not_found')
  })

  test('applies a change made on the current revision', ({ assert }) => {
    assert.equal(
      decideMutation({ current: { revision: 4 }, baseRevision: 4, idTaken: true }),
      'apply'
    )
  })

  test('a stale, newer or missing base revision is a conflict', ({ assert }) => {
    const current = { revision: 4 }
    assert.equal(decideMutation({ current, baseRevision: 3, idTaken: true }), 'conflict')
    assert.equal(decideMutation({ current, baseRevision: 5, idTaken: true }), 'conflict')
    assert.equal(decideMutation({ current, baseRevision: 0, idTaken: true }), 'conflict')
    assert.equal(decideMutation({ current, baseRevision: null, idTaken: true }), 'conflict')
  })
})
