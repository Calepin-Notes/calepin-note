import { test } from '@japa/runner'
import NotebookTransformer from '#transformers/notebook_transformer'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { savedSyncedAttributes } from '#tests/utils/sync'

test.group('NotebookTransformer', () => {
  test('matches the shared Notebook shape', async ({ assert }) => {
    const notebook = await NotebookFactory.merge({ ...savedSyncedAttributes(), icon: null }).make()

    const output = new NotebookTransformer(notebook).toObject()

    assert.deepEqual(output, {
      id: notebook.id,
      user_id: notebook.userId,
      revision: 1,
      sync_seq: 77,
      created_at: '2026-03-04T05:06:07.089Z',
      updated_at: '2026-03-04T06:06:07.089Z',
      deleted_at: null,
      name: notebook.name,
      parent_id: null,
      position: notebook.position,
      icon: null,
      is_default: false,
    })
  })

  test('formats a deletion date', async ({ assert }) => {
    const attributes = savedSyncedAttributes()
    const notebook = await NotebookFactory.merge({
      ...attributes,
      deletedAt: attributes.createdAt,
    }).make()

    assert.equal(
      new NotebookTransformer(notebook).toObject().deleted_at,
      '2026-03-04T05:06:07.089Z'
    )
  })
})
