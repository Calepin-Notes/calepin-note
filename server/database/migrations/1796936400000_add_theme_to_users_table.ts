import { BaseSchema } from '@adonisjs/lucid/schema'
import { themeFamilies } from '@calepin/shared'

const sqlList = (values: readonly string[]) => values.map((v) => `'${v}'`).join(',')

/**
 * Color theme of the account (issue #79, SPEC §8.9): `theme` is the family
 * chosen, null until the user chooses one (the apps then show Calepin);
 * `theme_step_seen_at` tells when the theme step of the first entry was
 * shown or skipped. Accounts that exist already never see that step.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('theme', 32).nullable()
      table.timestamp('theme_step_seen_at', { useTz: true }).nullable()
    })
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" ADD CONSTRAINT "${this.tableName}_theme_check" CHECK (theme IN (${sqlList(themeFamilies)}))`
    )
    this.defer(async (db) => {
      await db.from(this.tableName).update({ theme_step_seen_at: db.raw('now()') })
    })
  }

  async down() {
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" DROP CONSTRAINT "${this.tableName}_theme_check"`
    )
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('theme')
      table.dropColumn('theme_step_seen_at')
    })
  }
}
