import { test } from '@japa/runner'
import AssistantPromptTransformer from '#transformers/assistant_prompt_transformer'
import { AssistantPromptFactory } from '#database/factories/assistant_prompt_factory'
import { savedSyncedAttributes } from '#tests/utils/sync'

test.group('AssistantPromptTransformer', () => {
  test('matches the shared AssistantPrompt shape', async ({ assert }) => {
    const prompt = await AssistantPromptFactory.merge(savedSyncedAttributes()).make()

    assert.deepEqual(new AssistantPromptTransformer(prompt).toObject(), {
      id: prompt.id,
      user_id: prompt.userId,
      revision: 1,
      sync_seq: 77,
      created_at: '2026-03-04T05:06:07.089Z',
      updated_at: '2026-03-04T06:06:07.089Z',
      deleted_at: null,
      name: prompt.name,
      instruction: prompt.instruction,
    })
  })
})
