import { compose } from '@adonisjs/core/helpers'
import { NoteSchema } from '#database/schema'
import { withOwner } from '#models/mixins/owned'

/**
 * Markdown note of a user (SPEC §5). `status` is one of `noteStatuses`.
 * Read and written only through `OwnedRepository`; relations are not
 * declared on purpose: a preload would bypass the owner scope.
 */
export default class Note extends compose(NoteSchema, withOwner()) {
  static selfAssignPrimaryKey = true
}
