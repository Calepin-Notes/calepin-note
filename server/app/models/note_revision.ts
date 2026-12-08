import { v7 as uuidv7 } from 'uuid'
import { compose } from '@adonisjs/core/helpers'
import { beforeCreate } from '@adonisjs/lucid/orm'
import { NoteRevisionSchema } from '#database/schema'
import { withOwner } from '#models/mixins/owned'

/**
 * Server-only history entry of a note (SPEC §5). `author` is `user` or the
 * name of the MCP token that wrote the change. Never synced.
 */
export default class NoteRevision extends compose(NoteRevisionSchema, withOwner()) {
  static selfAssignPrimaryKey = true

  @beforeCreate()
  static assignId(revision: NoteRevision) {
    revision.id ??= uuidv7()
  }

  /**
   * Length of the body in characters (Unicode code points): the
   * `body_length` selected by history listings, which leave the body out,
   * otherwise counted on the loaded body.
   */
  get bodyLength(): number {
    const selected = this.$extras.body_length
    return selected === undefined ? [...this.body].length : Number(selected)
  }
}
