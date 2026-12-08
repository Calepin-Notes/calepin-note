import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { syncedBaseFields } from '#helpers/synced_wire'

test.group('helpers / synced_wire', () => {
  test('formats the common synced fields', ({ assert }) => {
    const createdAt = DateTime.fromISO('2026-01-02T03:04:05.006+02:00', { setZone: true })

    const output = syncedBaseFields({
      id: 'id-1',
      userId: 'user-1',
      revision: 3,
      syncSeq: 12,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    })

    assert.deepEqual(output, {
      id: 'id-1',
      user_id: 'user-1',
      revision: 3,
      sync_seq: 12,
      created_at: '2026-01-02T01:04:05.006Z',
      updated_at: '2026-01-02T01:04:05.006Z',
      deleted_at: null,
    })
  })

  test('formats a deletion date', ({ assert }) => {
    const now = DateTime.fromISO('2026-01-02T03:04:05.000Z')

    const output = syncedBaseFields({
      id: 'id',
      userId: 'u',
      revision: 1,
      syncSeq: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: now,
    })

    assert.equal(output.deleted_at, '2026-01-02T03:04:05.000Z')
  })
})
