import { BaseSchema } from '@adonisjs/lucid/schema'
import { pastelTokens } from '@calepin/shared'

/**
 * Tags (SPEC §5). A name is unique per user, case-insensitively, among the
 * tags that are not deleted. The color CHECK is generated from
 * `pastelTokens`.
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
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" ADD CONSTRAINT "${this.tableName}_color_check" CHECK (color IN (${pastelTokens.map((token) => `'${token}'`).join(',')}))`
    )
  }

  async down() {
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" DROP CONSTRAINT IF EXISTS "${this.tableName}_color_check"`
    )
    this.schema.raw(`DROP INDEX IF EXISTS "${this.tableName}_user_name_unique"`)
    this.schema.dropTable(this.tableName)
  }
}
