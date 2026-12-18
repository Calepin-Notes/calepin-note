import { BaseSchema } from '@adonisjs/lucid/schema'
import { entityFieldLimits } from '@calepin/shared'

/**
 * Template gallery (SPEC §8.6, issue #237): a template copied from the
 * built-in catalogue keeps the key of its entry, so the gallery can mark
 * the entry as added. Existing templates are the user's own (`null`).
 */
export default class extends BaseSchema {
  protected tableName = 'templates'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('catalog_key', entityFieldLimits.catalogKey).nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('catalog_key')
    })
  }
}
