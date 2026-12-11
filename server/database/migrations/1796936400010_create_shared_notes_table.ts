import { BaseSchema } from '@adonisjs/lucid/schema'
import { publicSlugPattern } from '@calepin/shared'

/**
 * Public links of notes (SPEC §5 `shared_notes`, §8.8). A synced row like
 * the others (revision, `sync_seq`, tombstone) but written by the server
 * only, when the owner shares or stops sharing a note. A revoked link keeps
 * its row; the partial unique index allows one live link per note. The slug
 * CHECK is generated from `publicSlugPattern`.
 */
export default class extends BaseSchema {
  protected tableName = 'shared_notes'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.uuid('note_id').notNullable().references('id').inTable('notes').onDelete('CASCADE')
      table.string('public_slug', 22).notNullable().unique()
      table.timestamp('revoked_at', { useTz: true }).nullable()
      table.integer('revision').notNullable()
      table.bigInteger('sync_seq').notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()
      table.unique(['user_id', 'sync_seq'])
      table.index(['note_id'])
    })
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" ADD CONSTRAINT "${this.tableName}_public_slug_check" CHECK (public_slug ~ '${publicSlugPattern.source}')`
    )
    this.schema.raw(
      `CREATE UNIQUE INDEX "${this.tableName}_live_note_unique" ON "${this.tableName}" (note_id) WHERE revoked_at IS NULL AND deleted_at IS NULL`
    )
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
