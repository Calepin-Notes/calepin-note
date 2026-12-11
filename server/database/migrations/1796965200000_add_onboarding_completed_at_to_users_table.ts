import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * First-launch assistant (issue #82, SPEC §8.9): `onboarding_completed_at`
 * tells when the assistant was finished or skipped, null until then.
 * Accounts that exist already never see it open by itself.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.timestamp('onboarding_completed_at', { useTz: true }).nullable()
    })
    this.defer(async (db) => {
      await db.from(this.tableName).update({ onboarding_completed_at: db.raw('now()') })
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('onboarding_completed_at')
    })
  }
}
