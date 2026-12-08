import { BaseSchema } from '@adonisjs/lucid/schema'
import { noteStatuses } from '@calepin/shared'

/**
 * Markdown notes (SPEC §5). `trashed_at` is the user's trash; `deleted_at`
 * the sync tombstone. The status CHECK is generated from `noteStatuses`.
 */
export default class extends BaseSchema {
  protected tableName = 'notes'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.text('title').notNullable().defaultTo('')
      table.text('body').notNullable().defaultTo('')
      table.string('status', 16).notNullable().defaultTo('none')
      table.boolean('pinned').notNullable().defaultTo(false)
      table.uuid('notebook_id').notNullable().references('id').inTable('notebooks')
      table.timestamp('trashed_at', { useTz: true }).nullable()
      table.boolean('agent_unread').notNullable().defaultTo(false)
      table.integer('revision').notNullable()
      table.bigInteger('sync_seq').notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()
      table.unique(['user_id', 'sync_seq'])
      table.index(['notebook_id'])
    })
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" ADD CONSTRAINT "${this.tableName}_status_check" CHECK (status IN (${noteStatuses.map((status) => `'${status}'`).join(',')}))`
    )
  }

  async down() {
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" DROP CONSTRAINT IF EXISTS "${this.tableName}_status_check"`
    )
    this.schema.dropTable(this.tableName)
  }
}
