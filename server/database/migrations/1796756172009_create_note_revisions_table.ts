import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Server-only history of notes (SPEC §5): one row per accepted change of the
 * title or body, the latest 50 kept per note.
 */
export default class extends BaseSchema {
  protected tableName = 'note_revisions'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.uuid('note_id').notNullable().references('id').inTable('notes').onDelete('CASCADE')
      table.integer('revision').notNullable()
      table.text('title').notNullable()
      table.text('body').notNullable()
      table.string('author', 100).notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.index(['note_id', 'revision'])
      table.index(['user_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
