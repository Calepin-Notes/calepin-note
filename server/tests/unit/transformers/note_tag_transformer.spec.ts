import { test } from '@japa/runner'
import NoteTagTransformer from '#transformers/note_tag_transformer'
import { NoteTagFactory } from '#database/factories/note_tag_factory'
import { savedSyncedAttributes } from '#tests/utils/sync'

test.group('NoteTagTransformer', () => {
  test('matches the shared NoteTag shape', async ({ assert }) => {
    const link = await NoteTagFactory.merge({
      ...savedSyncedAttributes(),
      noteId: '0190c0de-0000-7000-8000-000000000001',
      tagId: '0190c0de-0000-7000-8000-000000000002',
    }).make()

    assert.deepEqual(new NoteTagTransformer(link).toObject(), {
      id: link.id,
      user_id: link.userId,
      revision: 1,
      sync_seq: 77,
      created_at: '2026-03-04T05:06:07.089Z',
      updated_at: '2026-03-04T06:06:07.089Z',
      deleted_at: null,
      note_id: '0190c0de-0000-7000-8000-000000000001',
      tag_id: '0190c0de-0000-7000-8000-000000000002',
    })
  })
})
