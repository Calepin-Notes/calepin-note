import { BaseSchema } from '@adonisjs/lucid/schema'
import { userTokenTypes } from '#constants/user_tokens'

const emailChange = 'email_change'

/**
 * E-mail change (SPEC §9, phase 13): the link sent to the new address is a
 * `user_tokens` row of type `email_change`, which keeps the address it
 * confirms in `new_email` until the link is opened.
 */
export default class extends BaseSchema {
  protected tableName = 'user_tokens'
  private constraint = `${this.tableName}_type_check`

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('new_email', 254).nullable()
    })
    this.schema.raw(`ALTER TABLE "${this.tableName}" DROP CONSTRAINT "${this.constraint}"`)
    this.schema.raw(this.typeCheck(userTokenTypes))
  }

  async down() {
    this.schema.raw(`DELETE FROM "${this.tableName}" WHERE type = '${emailChange}'`)
    this.schema.raw(`ALTER TABLE "${this.tableName}" DROP CONSTRAINT "${this.constraint}"`)
    this.schema.raw(this.typeCheck(userTokenTypes.filter((type) => type !== emailChange)))
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('new_email')
    })
  }

  private typeCheck(types: readonly string[]): string {
    return `ALTER TABLE "${this.tableName}" ADD CONSTRAINT "${this.constraint}" CHECK (type IN (${types.map((type) => `'${type}'`).join(',')}))`
  }
}
