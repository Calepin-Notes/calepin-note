import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import factory from '@adonisjs/lucid/factories'
import Notebook from '#models/notebook'
import { fillSyncedDefaults } from '#database/factories/synced_defaults'

/**
 * Notebooks; owner overridable with `.merge({ userId })`, created otherwise.
 */
export const NotebookFactory = factory
  .define(Notebook, ({ faker }) => ({
    id: uuidv7(),
    name: faker.word.noun({ length: { min: 3, max: 12 } }),
    parentId: null,
    position: faker.number.int({ min: 1, max: 100 }),
    icon: faker.helpers.arrayElement([null, 'book', 'folder', 'star']),
    isDefault: false,
    revision: 1,
  }))
  .state('deleted', (notebook) => {
    notebook.deletedAt = DateTime.now()
  })
  .before('create', (_, notebook, ctx) => fillSyncedDefaults(notebook, ctx))
  .build()
