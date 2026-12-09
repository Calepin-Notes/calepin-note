import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * A token name is unique per account (SPEC §10): it identifies the agent
 * in the activity panel and the note history.
 */
export default class extends BaseSchema {
  protected tableName = 'auth_access_tokens'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.unique(['tokenable_id', 'name'])
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropUnique(['tokenable_id', 'name'])
    })
  }
}
