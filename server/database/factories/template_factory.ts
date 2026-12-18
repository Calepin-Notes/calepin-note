import { v7 as uuidv7 } from 'uuid'
import factory from '@adonisjs/lucid/factories'
import Template from '#models/template'
import { fillSyncedDefaults } from '#database/factories/synced_defaults'

/**
 * Note templates; owner overridable with `.merge({ userId })`.
 */
export const TemplateFactory = factory
  .define(Template, ({ faker }) => ({
    id: uuidv7(),
    title: faker.lorem.words(3),
    body: `## ${faker.lorem.words(2)}\n\n${faker.lorem.paragraph()}`,
    catalogKey: null,
    revision: 1,
  }))
  .before('create', (_, template, ctx) => fillSyncedDefaults(template, ctx))
  .build()
