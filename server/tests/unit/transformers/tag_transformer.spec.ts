import { test } from '@japa/runner'
import TagTransformer from '#transformers/tag_transformer'
import { TagFactory } from '#database/factories/tag_factory'
import { savedSyncedAttributes } from '#tests/utils/sync'

test.group('TagTransformer', () => {
  test('matches the shared Tag shape', async ({ assert }) => {
    const tag = await TagFactory.merge(savedSyncedAttributes()).make()

    assert.deepEqual(new TagTransformer(tag).toObject(), {
      id: tag.id,
      user_id: tag.userId,
      revision: 1,
      sync_seq: 77,
      created_at: '2026-03-04T05:06:07.089Z',
      updated_at: '2026-03-04T06:06:07.089Z',
      deleted_at: null,
      name: tag.name,
      color: tag.color,
    })
  })
})
