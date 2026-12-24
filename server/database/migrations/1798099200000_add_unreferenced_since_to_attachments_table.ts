import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Purge of unused attachments (issue #68): when the nightly job first saw
 * that nothing references the attachment any more. Server only: never sent
 * to the apps, and setting it does not change `revision` nor `sync_seq`.
 */
export default class extends BaseSchema {
  protected tableName = 'attachments'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.timestamp('unreferenced_since', { useTz: true }).nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('unreferenced_since')
    })
  }
}
