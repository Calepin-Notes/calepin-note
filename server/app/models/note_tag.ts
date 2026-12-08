import { compose } from '@adonisjs/core/helpers'
import { NoteTagSchema } from '#database/schema'
import { withOwner } from '#models/mixins/owned'

/**
 * Link between a note and a tag of the same user (SPEC §5). Read and
 * written only through `OwnedRepository`; relations are not declared on
 * purpose: a preload would bypass the owner scope.
 */
export default class NoteTag extends compose(NoteTagSchema, withOwner()) {
  static selfAssignPrimaryKey = true
}
