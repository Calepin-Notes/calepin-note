import { BaseSchema } from '@adonisjs/lucid/schema'
import { maxAppVersionLength } from '@calepin/shared'

/**
 * What is new (SPEC §8.9, issue #283): the last version whose news the
 * account has seen, on any device. Null for the accounts that exist
 * already: the release that brings this column is announced to them.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('last_seen_version', maxAppVersionLength).nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('last_seen_version')
    })
  }
}
