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
}
