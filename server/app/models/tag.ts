import { compose } from '@adonisjs/core/helpers'
import { TagSchema } from '#database/schema'
import { withOwner } from '#models/mixins/owned'

/**
 * Tag of a user (SPEC §5): the name is unique per user, case-insensitively,
 * among live tags. Read and written only through `OwnedRepository`.
 */
export default class Tag extends compose(TagSchema, withOwner()) {
  static selfAssignPrimaryKey = true
}
