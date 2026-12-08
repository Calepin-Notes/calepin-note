import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import factory from '@adonisjs/lucid/factories'
import { pastelTokens } from '@calepin/shared'
import Tag from '#models/tag'
import { fillSyncedDefaults } from '#database/factories/synced_defaults'

/**
 * Tags; owner overridable with `.merge({ userId })`. Names carry a random
 * suffix so that several tags of one user never collide.
 */
export const TagFactory = factory
  .define(Tag, ({ faker }) => ({
    id: uuidv7(),
    name: `${faker.word.adjective({ length: { min: 3, max: 10 } })}-${faker.string.alphanumeric(5)}`,
    color: faker.helpers.arrayElement(pastelTokens),
    revision: 1,
  }))
  .state('deleted', (tag) => {
    tag.deletedAt = DateTime.now()
  })
  .before('create', (_, tag, ctx) => fillSyncedDefaults(tag, ctx))
  .build()
