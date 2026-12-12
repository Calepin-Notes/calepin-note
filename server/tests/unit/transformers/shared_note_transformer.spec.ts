import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import SharedNoteTransformer from '#transformers/shared_note_transformer'
import { SharedNoteFactory } from '#database/factories/shared_note_factory'

test.group('SharedNoteTransformer', () => {
  test('matches the shared SharedNote shape exactly', async ({ assert }) => {
    const share = await SharedNoteFactory.merge({
      id: '0190c0de-0000-7000-8000-000000000030',
      userId: '0190c0de-0000-7000-8000-000000000031',
      noteId: '0190c0de-0000-7000-8000-000000000032',
      publicSlug: 'AbCdEfGhIjKlMnOpQrSt_-',
      revokedAt: DateTime.fromISO('2026-12-11T09:30:00.000Z'),
      revision: 2,
      syncSeq: 42,
      createdAt: DateTime.fromISO('2026-12-11T08:00:00.000Z'),
      updatedAt: DateTime.fromISO('2026-12-11T09:30:00.000Z'),
      deletedAt: DateTime.fromISO('2026-12-11T10:00:00.000Z'),
    }).make()

    assert.deepEqual(new SharedNoteTransformer(share).toObject(), {
      id: '0190c0de-0000-7000-8000-000000000030',
      user_id: '0190c0de-0000-7000-8000-000000000031',
      note_id: '0190c0de-0000-7000-8000-000000000032',
      public_slug: 'AbCdEfGhIjKlMnOpQrSt_-',
      revoked_at: '2026-12-11T09:30:00.000Z',
      revision: 2,
      sync_seq: 42,
      created_at: '2026-12-11T08:00:00.000Z',
      updated_at: '2026-12-11T09:30:00.000Z',
      deleted_at: '2026-12-11T10:00:00.000Z',
    })
  })

  test('a live link has null revoked_at and deleted_at', async ({ assert }) => {
    const share = await SharedNoteFactory.merge({
      userId: '0190c0de-0000-7000-8000-000000000031',
      noteId: '0190c0de-0000-7000-8000-000000000032',
      syncSeq: 7,
      deletedAt: null,
      createdAt: DateTime.now(),
      updatedAt: DateTime.now(),
    }).make()

    const output = new SharedNoteTransformer(share).toObject()

    assert.isNull(output.revoked_at)
    assert.isNull(output.deleted_at)
  })
})
