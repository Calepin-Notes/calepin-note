import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Links between notes and tags (SPEC §5), synced like any entity. A live
 * link is unique per (note, tag).
 */
export default class extends BaseSchema {
  protected tableName = 'note_tags'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.uuid('note_id').notNullable().references('id').inTable('notes')
      table.uuid('tag_id').notNullable().references('id').inTable('tags')
      table.integer('revision').notNullable()
      table.bigInteger('sync_seq').notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()
      table.unique(['user_id', 'sync_seq'])
      table.index(['note_id'])
      table.index(['tag_id'])
    })
    this.schema.raw(
      `CREATE UNIQUE INDEX "${this.tableName}_note_tag_unique" ON "${this.tableName}" (note_id, tag_id) WHERE deleted_at IS NULL`
    )
  }

  async down() {
    this.schema.raw(`DROP INDEX IF EXISTS "${this.tableName}_note_tag_unique"`)
    this.schema.dropTable(this.tableName)
  }
}
