import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Provider, models and custom address of the AI assistant (SPEC §9, issue #134), shared by
 * the user's devices; null until they are chosen. The keys stay on each
 * device: there is no column for them.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.jsonb('assistant_settings').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('assistant_settings')
    })
  }
}
