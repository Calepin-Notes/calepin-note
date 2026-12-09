import { BaseSchema } from '@adonisjs/lucid/schema'
import { agentActions, maxTokenNameLength } from '@calepin/shared'

/**
 * One row per MCP tool call (SPEC §5, §10), written by the server only and
 * pulled by the clients in `sync_seq` order. Kept 30 days. A revoked token
 * leaves its rows with `token_id` null and its name. The action CHECK is
 * generated from `agentActions`.
 */
export default class extends BaseSchema {
  protected tableName = 'agent_activity'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table
        .integer('token_id')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('auth_access_tokens')
        .onDelete('SET NULL')
      table.string('token_name', maxTokenNameLength).notNullable()
      table.string('tool', 64).notNullable()
      table.string('action', 8).notNullable()
      table.uuid('note_id').nullable().references('id').inTable('notes').onDelete('SET NULL')
      table.bigInteger('sync_seq').notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.unique(['user_id', 'sync_seq'])
      table.index(['created_at'])
    })
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" ADD CONSTRAINT "${this.tableName}_action_check" CHECK (action IN (${agentActions.map((action) => `'${action}'`).join(',')}))`
    )
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
