import { compose } from '@adonisjs/core/helpers'
import { AssistantPromptSchema } from '#database/schema'
import { withOwner } from '#models/mixins/owned'

/**
 * Prompt a user wrote for the inline AI assistant (SPEC §5, §8.7). Read and
 * written only through `OwnedRepository`.
 */
export default class AssistantPrompt extends compose(AssistantPromptSchema, withOwner()) {
  static selfAssignPrimaryKey = true
}
