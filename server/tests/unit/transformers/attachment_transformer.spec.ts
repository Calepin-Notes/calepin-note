import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import AttachmentTransformer from '#transformers/attachment_transformer'
import { AttachmentFactory } from '#database/factories/attachment_factory'

test.group('AttachmentTransformer', () => {
  test('matches the shared Attachment shape exactly', async ({ assert }) => {
    const sha256 = 'a'.repeat(64)
    const attachment = await AttachmentFactory.merge({
      id: '0190c0de-0000-7000-8000-000000000020',
      userId: '0190c0de-0000-7000-8000-000000000021',
      noteId: '0190c0de-0000-7000-8000-000000000022',
      filename: 'photo.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1234,
      sha256,
      revision: 2,
      syncSeq: 42,
      createdAt: DateTime.fromISO('2026-12-09T08:00:00.000Z'),
      updatedAt: DateTime.fromISO('2026-12-09T09:00:00.000Z'),
      deletedAt: DateTime.fromISO('2026-12-09T10:00:00.000Z'),
    }).make()

    assert.deepEqual(new AttachmentTransformer(attachment).toObject(), {
      id: '0190c0de-0000-7000-8000-000000000020',
      user_id: '0190c0de-0000-7000-8000-000000000021',
      note_id: '0190c0de-0000-7000-8000-000000000022',
      filename: 'photo.jpg',
      mime_type: 'image/jpeg',
      size_bytes: 1234,
      sha256,
      revision: 2,
      sync_seq: 42,
      created_at: '2026-12-09T08:00:00.000Z',
      updated_at: '2026-12-09T09:00:00.000Z',
      deleted_at: '2026-12-09T10:00:00.000Z',
    })
  })

  test('has a null deleted_at for a live row and leaks no storage detail', async ({ assert }) => {
    const attachment = await AttachmentFactory.merge({
      deletedAt: null,
      createdAt: DateTime.now(),
      updatedAt: DateTime.now(),
    }).make()

    const output = new AttachmentTransformer(attachment).toObject()

    assert.isNull(output.deleted_at)
    assert.deepEqual(Object.keys(output).sort(), [
      'created_at',
      'deleted_at',
      'filename',
      'id',
      'mime_type',
      'note_id',
      'revision',
      'sha256',
      'size_bytes',
      'sync_seq',
      'updated_at',
      'user_id',
    ])
  })
})
