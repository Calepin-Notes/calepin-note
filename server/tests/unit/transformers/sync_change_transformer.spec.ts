import { test } from '@japa/runner'
import SyncChangeTransformer from '#transformers/sync_change_transformer'
import NoteTransformer from '#transformers/note_transformer'
import TagTransformer from '#transformers/tag_transformer'
import { NoteFactory } from '#database/factories/note_factory'
import { TagFactory } from '#database/factories/tag_factory'
import { savedSyncedAttributes } from '#tests/utils/sync'

test.group('SyncChangeTransformer', () => {
  test('wraps each entity in its own wire shape', async ({ assert }) => {
    const note = await NoteFactory.merge(savedSyncedAttributes()).make()
    const tag = await TagFactory.merge(savedSyncedAttributes()).make()

    const noteChange = new SyncChangeTransformer({ entity: 'notes', row: note }).toObject()
    const tagChange = new SyncChangeTransformer({ entity: 'tags', row: tag }).toObject()

    assert.deepEqual(noteChange, { entity: 'notes', data: new NoteTransformer(note).toObject() })
    assert.deepEqual(tagChange, { entity: 'tags', data: new TagTransformer(tag).toObject() })
  })

  test('leaks no other field of the model', async ({ assert }) => {
    const note = await NoteFactory.merge(savedSyncedAttributes()).make()

    const output = new SyncChangeTransformer({ entity: 'notes', row: note }).toObject()

    assert.deepEqual(Object.keys(output), ['entity', 'data'])
    assert.notProperty(output.data, '$attributes')
  })
})
