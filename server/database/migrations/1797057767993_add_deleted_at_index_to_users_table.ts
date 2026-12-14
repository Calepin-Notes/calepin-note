import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Accounts waiting for their purge (SPEC §9): the daily purge reads them by
 * `deleted_at`. Partial index: live accounts (almost all rows) stay out.
 */
export default class extends BaseSchema {
  protected tableName = 'users'
  protected indexName = 'users_deleted_at_pending_index'

  async up() {
    this.schema.raw(
      `CREATE INDEX "${this.indexName}" ON "${this.tableName}" (deleted_at) WHERE deleted_at IS NOT NULL`
    )
  }

  async down() {
    this.schema.raw(`DROP INDEX IF EXISTS "${this.indexName}"`)
  }
}
