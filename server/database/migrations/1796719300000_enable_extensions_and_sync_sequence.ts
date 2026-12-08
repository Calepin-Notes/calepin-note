import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * pg_trgm powers fuzzy search (MCP search_notes). The global sync sequence
 * hands out `sync_seq` values to every accepted change (SPEC §5, §6).
 */
export default class extends BaseSchema {
  async up() {
    this.schema.raw('CREATE EXTENSION IF NOT EXISTS pg_trgm')
    this.schema.raw('CREATE SEQUENCE IF NOT EXISTS sync_seq AS bigint START 1')
  }

  async down() {
    this.schema.raw('DROP SEQUENCE IF EXISTS sync_seq')
  }
}
