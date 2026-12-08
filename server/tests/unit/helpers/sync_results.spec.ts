import { test } from '@japa/runner'
import {
  acceptedResult,
  conflictResult,
  needsServerVersion,
  rejectedResult,
} from '#helpers/sync_results'

test.group('helpers / sync_results', () => {
  test('builds an accepted result with the new revision and sync_seq', ({ assert }) => {
    assert.deepEqual(acceptedResult('m1', { revision: 2, syncSeq: 30 }), {
      mutation_id: 'm1',
      status: 'accepted',
      revision: 2,
      sync_seq: 30,
    })
  })

  test('builds a conflict result with the server version', ({ assert }) => {
    assert.deepEqual(conflictResult('m1', { id: 'x' }), {
      mutation_id: 'm1',
      status: 'conflict',
      server: { id: 'x' },
    })
  })

  test('a rejection carries the server entity only when given', ({ assert }) => {
    assert.deepEqual(rejectedResult('m1', 'not_found'), {
      mutation_id: 'm1',
      status: 'rejected',
      reason: 'not_found',
    })
    assert.deepEqual(rejectedResult('m1', 'duplicate', { id: 'x' }), {
      mutation_id: 'm1',
      status: 'rejected',
      reason: 'duplicate',
      server: { id: 'x' },
    })
  })

  test('an invalid rejection without server version needs one', ({ assert }) => {
    assert.isTrue(needsServerVersion(rejectedResult('m1', 'invalid')))
  })

  test('other results never need a server version', ({ assert }) => {
    assert.isFalse(needsServerVersion(rejectedResult('m1', 'invalid', { id: 'x' })))
    assert.isFalse(needsServerVersion(rejectedResult('m1', 'not_found')))
    assert.isFalse(needsServerVersion(rejectedResult('m1', 'duplicate', { id: 'x' })))
    assert.isFalse(needsServerVersion(acceptedResult('m1', { revision: 1, syncSeq: 2 })))
    assert.isFalse(needsServerVersion(conflictResult('m1', { id: 'x' })))
  })
})
