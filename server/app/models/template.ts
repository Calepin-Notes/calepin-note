import { compose } from '@adonisjs/core/helpers'
import { TemplateSchema } from '#database/schema'
import { withOwner } from '#models/mixins/owned'

/**
 * Note template of a user (SPEC §5, §8.6). Read and written only through
 * `OwnedRepository`.
 */
export default class Template extends compose(TemplateSchema, withOwner()) {
  static selfAssignPrimaryKey = true
}
