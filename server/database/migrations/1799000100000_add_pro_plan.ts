import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Paid plan « Pro » (SPEC §9, issue #502): a second value of `users.plan`,
 * files up to 10 MB, and the accounts that keep unlimited MCP tokens.
 *
 * `unlimited_access_tokens` is on by default: every account created until
 * the paid plan opens keeps it. The migration that opens the plan (issue
 * #503) turns the default off, for the accounts created after it.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('users', (table) => {
      table.boolean('unlimited_access_tokens').notNullable().defaultTo(true)
    })
    this.replaceCheck('users', 'users_plan_check', `plan IN ('free','pro')`)
    this.replaceCheck(
      'attachments',
      'attachments_size_bytes_check',
      `size_bytes BETWEEN 1 AND ${10 * 1024 * 1024}`
    )
  }

  /** No image is lost: `NOT VALID` spares the files over 1 MB already stored. */
  async down() {
    this.replaceCheck(
      'attachments',
      'attachments_size_bytes_check',
      `size_bytes BETWEEN 1 AND ${1024 * 1024}`,
      'NOT VALID'
    )
    this.schema.raw(`UPDATE users SET plan = 'free', plan_expires_at = NULL WHERE plan = 'pro'`)
    this.replaceCheck('users', 'users_plan_check', `plan IN ('free')`)
    this.schema.alterTable('users', (table) => {
      table.dropColumn('unlimited_access_tokens')
    })
  }

  private replaceCheck(table: string, name: string, condition: string, option = '') {
    this.schema.raw(`ALTER TABLE "${table}" DROP CONSTRAINT "${name}"`)
    this.schema.raw(
      `ALTER TABLE "${table}" ADD CONSTRAINT "${name}" CHECK (${condition}) ${option}`
    )
  }
}
