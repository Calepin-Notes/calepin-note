import { test } from '@japa/runner'
import TemplateTransformer from '#transformers/template_transformer'
import { TemplateFactory } from '#database/factories/template_factory'
import { savedSyncedAttributes } from '#tests/utils/sync'

test.group('TemplateTransformer', () => {
  test('matches the shared Template shape', async ({ assert }) => {
    const template = await TemplateFactory.merge(savedSyncedAttributes()).make()

    assert.deepEqual(new TemplateTransformer(template).toObject(), {
      id: template.id,
      user_id: template.userId,
      revision: 1,
      sync_seq: 77,
      created_at: '2026-03-04T05:06:07.089Z',
      updated_at: '2026-03-04T06:06:07.089Z',
      deleted_at: null,
      title: template.title,
      body: template.body,
      catalog_key: null,
    })
  })

  test('exposes the gallery key of a copied template', async ({ assert }) => {
    const template = await TemplateFactory.merge({
      ...savedSyncedAttributes(),
      catalogKey: 'work-meeting',
    }).make()

    assert.equal(new TemplateTransformer(template).toObject().catalog_key, 'work-meeting')
  })
})
