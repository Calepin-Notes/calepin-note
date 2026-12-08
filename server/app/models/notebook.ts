import { compose } from '@adonisjs/core/helpers'
import { NotebookSchema } from '#database/schema'
import { withOwner } from '#models/mixins/owned'

/**
 * Notebook of a user (SPEC §5), nested through `parentId`. Read and written
 * only through `OwnedRepository`; relations are not declared on purpose:
 * a preload would bypass the owner scope.
 */
export default class Notebook extends compose(NotebookSchema, withOwner()) {
  static selfAssignPrimaryKey = true
}
