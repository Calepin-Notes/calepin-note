import { test } from '@japa/runner'
import PublicSharedNoteTransformer from '#transformers/public_shared_note_transformer'
import { NoteFactory } from '#database/factories/note_factory'
import { savedSyncedAttributes } from '#tests/utils/sync'

test.group('PublicSharedNoteTransformer', () => {
  test('matches the shared PublicSharedNote shape exactly', async ({ assert }) => {
    const note = await NoteFactory.merge({
      ...savedSyncedAttributes(),
      notebookId: '0190c0de-0000-7000-8000-000000000009',
      title: 'Recipe',
      body: '# Soup\n\nLeeks.',
    }).make()

    const output = new PublicSharedNoteTransformer(note).toObject()

    assert.deepEqual(output, {
      title: 'Recipe',
      body: '# Soup\n\nLeeks.',
      updated_at: '2026-03-04T06:06:07.089Z',
    })
  })

  test('leaks nothing else of the note or of its owner', async ({ assert }) => {
    const attributes = savedSyncedAttributes()
    const note = await NoteFactory.merge({
      ...attributes,
      notebookId: '0190c0de-0000-7000-8000-000000000009',
      status: 'active',
      pinned: true,
      agentUnread: true,
      trashedAt: attributes.createdAt,
    }).make()

    const output = new PublicSharedNoteTransformer(note).toObject()
    const serialized = JSON.stringify(output)

    assert.deepEqual(Object.keys(output).sort(), ['body', 'title', 'updated_at'])
    assert.notInclude(serialized, note.id)
    assert.notInclude(serialized, note.userId)
    assert.notInclude(serialized, note.notebookId)
    assert.notAnyProperties(output, [
      'id',
      'user_id',
      'notebook_id',
      'status',
      'tags',
      'agent_unread',
      'pinned',
    ])
  })
})
