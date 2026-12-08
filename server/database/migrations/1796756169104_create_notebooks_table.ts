import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Notebooks, nested through `parent_id` (SPEC §5). Synced entity: common
 * columns and the `(user_id, sync_seq)` index read by pulls
 * (docs/sync-protocol.md).
 */
export default class extends BaseSchema {
  protected tableName = 'notebooks'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.string('name', 200).notNullable()
      table.uuid('parent_id').nullable().references('id').inTable(this.tableName)
      table.double('position').notNullable().defaultTo(0)
      table.string('icon', 64).nullable()
      table.boolean('is_default').notNullable().defaultTo(false)
      table.integer('revision').notNullable()
      table.bigInteger('sync_seq').notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()
      table.unique(['user_id', 'sync_seq'])
      table.index(['parent_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
