import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import { entityFieldLimits, type SyncPullResponse, type SyncPushResponse } from '@calepin/shared'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { TemplateFactory } from '#database/factories/template_factory'
import { mutation, pullAs, pushAs, templatePayload } from '#tests/utils/sync'

/** Gallery key of a template copied from the built-in catalogue (issue #237). */
test.group('Sync: catalog_key of templates', (group) => {
  setupHttpGroup(group)

  test('a pushed template keeps its gallery key', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const id = uuidv7()

    const response = await pushAs(client, user, [
      mutation({
        entity: 'templates',
        id,
        data: templatePayload(id, { catalog_key: 'work-meeting' }),
      }),
    ])

    assert.equal((response.body() as SyncPushResponse).results[0]?.status, 'accepted')
    const row = await db.from('templates').where('id', id).first()
    assert.equal(row.catalog_key, 'work-meeting')
  })

  test('an update without the key keeps it', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const template = await TemplateFactory.merge({
      userId: user.id,
      catalogKey: 'dev-bug',
    }).create()
    const data = templatePayload(template.id, { title: 'Edited' })
    delete data.catalog_key

    await pushAs(client, user, [
      mutation({ entity: 'templates', id: template.id, baseRevision: 1, data }),
    ])

    const row = await db.from('templates').where('id', template.id).first()
    assert.equal(row.title, 'Edited')
    assert.equal(row.catalog_key, 'dev-bug')
  })

  test('a key longer than the limit is rejected as invalid, nothing stored', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const id = uuidv7()
    const key = 'k'.repeat(entityFieldLimits.catalogKey + 1)

    const response = await pushAs(client, user, [
      mutation({ entity: 'templates', id, data: templatePayload(id, { catalog_key: key }) }),
    ])

    assert.containsSubset((response.body() as SyncPushResponse).results[0], {
      status: 'rejected',
      reason: 'invalid',
    })
    assert.isNull(await db.from('templates').where('id', id).first())
  })

  test('a key outside the gallery format is rejected as invalid', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const id = uuidv7()

    const response = await pushAs(client, user, [
      mutation({
        entity: 'templates',
        id,
        data: templatePayload(id, { catalog_key: 'Bug Report/../x' }),
      }),
    ])

    assert.containsSubset((response.body() as SyncPushResponse).results[0], {
      status: 'rejected',
      reason: 'invalid',
    })
    assert.isNull(await db.from('templates').where('id', id).first())
  })

  test('a pull returns the key', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const template = await TemplateFactory.merge({
      userId: user.id,
      catalogKey: 'life-trip',
    }).create()

    const response = await pullAs(client, user)

    const [change] = (response.body() as SyncPullResponse).changes
    assert.equal(change?.data.id, template.id)
    assert.equal((change?.data as { catalog_key?: string }).catalog_key, 'life-trip')
  })

  test("another user's template is treated as nonexistent", async ({ client, assert }) => {
    const alice = await UserFactory.create()
    const bob = await UserFactory.create()
    const template = await TemplateFactory.merge({ userId: alice.id, catalogKey: null }).create()

    const response = await pushAs(client, bob, [
      mutation({
        entity: 'templates',
        id: template.id,
        baseRevision: 1,
        data: templatePayload(template.id, { catalog_key: 'work-meeting' }),
      }),
    ])

    assert.containsSubset((response.body() as SyncPushResponse).results[0], {
      status: 'rejected',
      reason: 'not_found',
    })
    const row = await db.from('templates').where('id', template.id).first()
    assert.isNull(row.catalog_key)
    assert.equal(row.user_id, alice.id)
  })
})
