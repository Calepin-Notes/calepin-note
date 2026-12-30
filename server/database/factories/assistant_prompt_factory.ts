import { v7 as uuidv7 } from 'uuid'
import factory from '@adonisjs/lucid/factories'
import AssistantPrompt from '#models/assistant_prompt'
import { fillSyncedDefaults } from '#database/factories/synced_defaults'

/**
 * Prompts of the AI assistant; owner overridable with `.merge({ userId })`.
 */
export const AssistantPromptFactory = factory
  .define(AssistantPrompt, ({ faker }) => ({
    id: uuidv7(),
    name: faker.lorem.words(2),
    instruction: faker.lorem.sentence(),
    revision: 1,
  }))
  .before('create', (_, prompt, ctx) => fillSyncedDefaults(prompt, ctx))
  .build()
