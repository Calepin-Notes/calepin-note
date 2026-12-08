import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Result of every pushed mutation, so that a replayed push gets the very
 * same answer (idempotence, SPEC §6).
 */
export default class extends BaseSchema {
  protected tableName = 'sync_mutations'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.uuid('mutation_id').notNullable()
      table.jsonb('result').notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.primary(['user_id', 'mutation_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
