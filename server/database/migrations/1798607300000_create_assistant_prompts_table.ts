import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * The user's own prompts for the inline AI assistant (SPEC §5, §8.7),
 * synced like any entity.
 */
export default class extends BaseSchema {
  protected tableName = 'assistant_prompts'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.text('name').notNullable()
      table.text('instruction').notNullable()
      table.integer('revision').notNullable()
      table.bigInteger('sync_seq').notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()
      table.unique(['user_id', 'sync_seq'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
