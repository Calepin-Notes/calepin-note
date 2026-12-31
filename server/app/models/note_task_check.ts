import { v7 as uuidv7 } from 'uuid'
import { compose } from '@adonisjs/core/helpers'
import { beforeCreate } from '@adonisjs/lucid/orm'
import { NoteTaskCheckSchema } from '#database/schema'
import { withOwner } from '#models/mixins/owned'

/**
 * Tasks the user checked in a note at one moment (SPEC §8.4). `checked_at`
 * comes from the device; `created_at` is when the server accepted the
 * change, the cursor of the statistics. Server-only, never synced; goes
 * away with its note.
 */
export default class NoteTaskCheck extends compose(NoteTaskCheckSchema, withOwner()) {
  static selfAssignPrimaryKey = true

  @beforeCreate()
  static assignId(check: NoteTaskCheck) {
    check.id ??= uuidv7()
  }
}
