import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Tags (SPEC §5). A name is unique per user, case-insensitively, among the
 * tags that are not deleted.
 */
export default class extends BaseSchema {
  protected tableName = 'tags'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.string('name', 100).notNullable()
      table.string('color', 32).notNullable()
      table.integer('revision').notNullable()
      table.bigInteger('sync_seq').notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()
      table.unique(['user_id', 'sync_seq'])
    })
    this.schema.raw(
      `CREATE UNIQUE INDEX "${this.tableName}_user_name_unique" ON "${this.tableName}" (user_id, lower(name)) WHERE deleted_at IS NULL`
    )
  }

  async down() {
    this.schema.raw(`DROP INDEX IF EXISTS "${this.tableName}_user_name_unique"`)
    this.schema.dropTable(this.tableName)
  }
}
