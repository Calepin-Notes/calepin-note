import { test } from '@japa/runner'
import NoteTransformer from '#transformers/note_transformer'
import { NoteFactory } from '#database/factories/note_factory'
import { savedSyncedAttributes } from '#tests/utils/sync'

test.group('NoteTransformer', () => {
  test('matches the shared Note shape', async ({ assert }) => {
    const attributes = savedSyncedAttributes()
    const note = await NoteFactory.merge({
      ...attributes,
      notebookId: '0190c0de-0000-7000-8000-000000000009',
      trashedAt: attributes.createdAt,
    }).make()

    const output = new NoteTransformer(note).toObject()

    assert.deepEqual(output, {
      id: note.id,
      user_id: note.userId,
      revision: 1,
      sync_seq: 77,
      created_at: '2026-03-04T05:06:07.089Z',
      updated_at: '2026-03-04T06:06:07.089Z',
      deleted_at: null,
      title: note.title,
      body: note.body,
      status: note.status,
      pinned: note.pinned,
      notebook_id: '0190c0de-0000-7000-8000-000000000009',
      trashed_at: '2026-03-04T05:06:07.089Z',
      agent_unread: false,
    })
  })

  test('a note outside the trash has a null trashed_at', async ({ assert }) => {
    const note = await NoteFactory.merge(savedSyncedAttributes()).make()

    assert.isNull(new NoteTransformer(note).toObject().trashed_at)
  })
})
