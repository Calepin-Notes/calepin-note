import { BaseSchema } from '@adonisjs/lucid/schema'
import { userTokenTypes } from '#constants/user_tokens'

/**
 * Single-use tokens sent by e-mail (verification, password reset).
 * Only a SHA-256 hash of the token is stored.
 */
export default class extends BaseSchema {
  protected tableName = 'user_tokens'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.string('type', 32).notNullable()
      table.string('token_hash', 64).notNullable().unique()
      table.timestamp('expires_at', { useTz: true }).notNullable()
      table.timestamp('used_at', { useTz: true }).nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.index(['user_id', 'type'])
    })
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" ADD CONSTRAINT "${this.tableName}_type_check" CHECK (type IN (${userTokenTypes.map((t) => `'${t}'`).join(',')}))`
    )
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
