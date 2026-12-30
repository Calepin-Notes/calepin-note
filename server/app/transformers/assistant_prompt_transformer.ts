import type AssistantPrompt from '#models/assistant_prompt'
import type { AssistantPrompt as AssistantPromptWire } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { syncedBaseFields } from '#helpers/synced_wire'

/**
 * Wire shape of a prompt of the AI assistant: the shared `AssistantPrompt` type.
 */
export default class AssistantPromptTransformer extends BaseTransformer<AssistantPrompt> {
  toObject(): AssistantPromptWire {
    return {
      ...syncedBaseFields(this.resource),
      name: this.resource.name,
      instruction: this.resource.instruction,
    }
  }
}
