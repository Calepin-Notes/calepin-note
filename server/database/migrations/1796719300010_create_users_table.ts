import { BaseSchema } from '@adonisjs/lucid/schema'
import { locales, plans } from '@calepin/shared'

const sqlList = (values: readonly string[]) => values.map((v) => `'${v}'`).join(',')

export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.string('email', 254).notNullable().unique()
      table.string('password').notNullable()
      table.timestamp('email_verified_at', { useTz: true }).nullable()
      table.string('locale', 8).notNullable().defaultTo('en')
      table.string('plan', 32).notNullable().defaultTo('free')
      table.timestamp('plan_expires_at', { useTz: true }).nullable()
      table.bigInteger('storage_used_bytes').notNullable().defaultTo(0)
      /** Encrypted with APP_KEY (phase 12). */
      table.text('totp_secret').nullable()
      /** Hashed recovery codes (phase 12). */
      table.jsonb('recovery_codes').nullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
    })
    /**
     * Case-insensitive uniqueness, even if a row bypasses the model.
     */
    this.schema.raw(
      `CREATE UNIQUE INDEX "${this.tableName}_email_lower_unique" ON "${this.tableName}" (lower(email))`
    )
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" ADD CONSTRAINT "${this.tableName}_locale_check" CHECK (locale IN (${sqlList(locales)}))`
    )
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" ADD CONSTRAINT "${this.tableName}_plan_check" CHECK (plan IN (${sqlList(plans)}))`
    )
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
