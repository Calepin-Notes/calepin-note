import { BaseSchema } from '@adonisjs/lucid/schema'
import { revisionAuthorKinds } from '@calepin/shared'

/**
 * Kind of the revision author (issue #12): `user` for the apps, `token`
 * for an MCP token whose name is `author`. Existing rows were all written
 * from the apps. The CHECK is generated from `revisionAuthorKinds`.
 */
export default class extends BaseSchema {
  protected tableName = 'note_revisions'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('author_kind', 8).notNullable().defaultTo('user')
    })
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" ADD CONSTRAINT "${this.tableName}_author_kind_check" CHECK (author_kind IN (${revisionAuthorKinds.map((kind) => `'${kind}'`).join(',')}))`
    )
  }

  async down() {
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" DROP CONSTRAINT IF EXISTS "${this.tableName}_author_kind_check"`
    )
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('author_kind')
    })
  }
}
