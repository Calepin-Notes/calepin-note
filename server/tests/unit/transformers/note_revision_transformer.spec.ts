import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import NoteRevisionTransformer from '#transformers/note_revision_transformer'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'

test.group('NoteRevisionTransformer', () => {
  test('matches the shared NoteRevision shape, without the owner', async ({ assert }) => {
    const revision = await NoteRevisionFactory.merge({
      id: '0190c0de-0000-7000-8000-000000000003',
      userId: '0190c0de-0000-7000-8000-000000000004',
      noteId: '0190c0de-0000-7000-8000-000000000005',
      revision: 7,
      createdAt: DateTime.fromISO('2026-03-04T05:06:07.089Z'),
    }).make()

    const output = new NoteRevisionTransformer(revision).toObject()

    assert.deepEqual(output, {
      id: '0190c0de-0000-7000-8000-000000000003',
      note_id: '0190c0de-0000-7000-8000-000000000005',
      revision: 7,
      title: revision.title,
      body: revision.body,
      author: 'user',
      author_kind: 'user',
      created_at: '2026-03-04T05:06:07.089Z',
    })
    assert.notInclude(JSON.stringify(output), '0190c0de-0000-7000-8000-000000000004')
  })
})
