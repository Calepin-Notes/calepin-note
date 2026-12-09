import { BaseSchema } from '@adonisjs/lucid/schema'
import { defaultTimeZone, maxTimeZoneLength } from '@calepin/shared'

/**
 * IANA time zone of the user (issue #37): the MCP server renders template
 * dates in it. The SPA records the browser's zone; UTC until then.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('time_zone', maxTimeZoneLength).notNullable().defaultTo(defaultTimeZone)
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('time_zone')
    })
  }
}
