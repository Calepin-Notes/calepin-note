import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Switch of the MCP access of an account (SPEC §8.7, issue #85): on for new
 * and existing accounts alike.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.boolean('mcp_enabled').notNullable().defaultTo(true)
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('mcp_enabled')
    })
  }
}
