import { compose } from '@adonisjs/core/helpers'
import { SharedNoteSchema } from '#database/schema'
import { withOwner } from '#models/mixins/owned'

/**
 * Public link of a note (SPEC §5 `shared_notes`, §8.8). Written by the
 * server only, when the owner shares or stops sharing the note. Read and
 * written only through `OwnedRepository`; the one read that cannot know the
 * owner beforehand (a visitor's slug) is `SharedSlugResolver`. Relations are
 * not declared on purpose: a preload would bypass the owner scope.
 */
export default class SharedNote extends compose(SharedNoteSchema, withOwner()) {
  static selfAssignPrimaryKey = true
}
