import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Activity statistics (SPEC §8.4) read the revisions of one user in
 * `(created_at, id)` order, a page at a time: the index lets a page stop
 * after its own rows instead of sorting the whole history of the account.
 */
export default class extends BaseSchema {
  protected tableName = 'note_revisions'
  protected indexName = 'note_revisions_user_id_created_at_id_index'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.index(['user_id', 'created_at', 'id'], this.indexName)
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropIndex(['user_id', 'created_at', 'id'], this.indexName)
    })
  }
}
