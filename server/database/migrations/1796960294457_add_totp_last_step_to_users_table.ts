import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Two-factor authentication (issue #141, SPEC §8.8): `totp_last_step` is the
 * RFC 6238 time step of the last TOTP code accepted for the account, so
 * that a code seen once is never accepted again. Null while two-factor
 * authentication is off.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.bigInteger('totp_last_step').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('totp_last_step')
    })
  }
}
