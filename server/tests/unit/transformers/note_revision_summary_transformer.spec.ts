import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import NoteRevisionSummaryTransformer from '#transformers/note_revision_summary_transformer'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'

const ids = {
  revision: '0190c0de-0000-7000-8000-000000000013',
  owner: '0190c0de-0000-7000-8000-000000000014',
  note: '0190c0de-0000-7000-8000-000000000015',
}

test.group('NoteRevisionSummaryTransformer', () => {
  test('matches the shared NoteRevisionSummary shape, without body nor owner', async ({
    assert,
  }) => {
    const revision = await NoteRevisionFactory.merge({
      id: ids.revision,
      userId: ids.owner,
      noteId: ids.note,
      revision: 7,
      body: 'secret body text',
      createdAt: DateTime.fromISO('2026-03-04T05:06:07.089Z'),
    }).make()

    const output = new NoteRevisionSummaryTransformer(revision).toObject()

    assert.deepEqual(output, {
      id: ids.revision,
      note_id: ids.note,
      revision: 7,
      title: revision.title,
      author: 'user',
      author_kind: 'user',
      created_at: '2026-03-04T05:06:07.089Z',
      body_length: 16,
    })
    assert.notInclude(JSON.stringify(output), ids.owner)
    assert.notInclude(JSON.stringify(output), 'secret body text')
  })

  test('counts code points, and prefers the length selected by the query', async ({ assert }) => {
    const createdAt = DateTime.now()
    const counted = await NoteRevisionFactory.merge({ body: 'a😀', createdAt }).make()
    const selected = await NoteRevisionFactory.merge({ body: '', createdAt }).make()
    selected.$extras.body_length = 4200

    assert.equal(new NoteRevisionSummaryTransformer(counted).toObject().body_length, 2)
    assert.equal(new NoteRevisionSummaryTransformer(selected).toObject().body_length, 4200)
  })
})
