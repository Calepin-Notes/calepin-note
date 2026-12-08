import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import { pastelTokens } from '@calepin/shared'
import { TagFactory } from '#database/factories/tag_factory'

test.group('Schema constraints: tags.color', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('accepts every pastel token', async ({ assert }) => {
    const tags = await TagFactory.merge(pastelTokens.map((color) => ({ color }))).createMany(
      pastelTokens.length
    )

    assert.sameMembers(
      tags.map((tag) => tag.color),
      [...pastelTokens]
    )
  })

  test('refuses a color outside the pastel tokens with a CHECK violation', async ({ assert }) => {
    const tag = await TagFactory.create()

    const error = await db
      .from('tags')
      .where('id', tag.id)
      .update({ color: 'neon' })
      .catch((caught: { code?: string; constraint?: string }) => caught)

    assert.containsSubset(error, { code: '23514', constraint: 'tags_color_check' })
  })
})
