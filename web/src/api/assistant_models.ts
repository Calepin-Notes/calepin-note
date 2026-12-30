import { AssistantError } from '@/helpers/assistant_errors'
import { openaiModelIds } from '@/helpers/assistant_models'
import { sendOpenai, withAnthropic, type ProviderAccess } from './assistant_provider'

/**
 * What the settings ask of the user's AI provider (SPEC §8.7, issue #135):
 * the models it offers, and whether it takes the key. Free calls: no model
 * runs. Both reject with an `AssistantError`, or with the abort error.
 */

/** Largest page of Anthropic's list; the SDK asks for the next ones by itself. */
const pageSize = 1000

function anthropicModels(access: ProviderAccess): Promise<string[]> {
  return withAnthropic(access, async (client) => {
    const ids: string[] = []
    // Most recent first: kept in that order.
    // No retry of the SDK's own: someone waits for the answer, and can ask again.
    const options = { signal: access.signal, maxRetries: 0 }
    for await (const model of client.models.list({ limit: pageSize }, options)) {
      ids.push(model.id)
    }
    return ids
  })
}

async function openaiModels(access: ProviderAccess): Promise<string[]> {
  const response = await sendOpenai(access, 'models')
  const body: unknown = await response.json().catch((error: unknown) => {
    if (access.signal.aborted) throw error
    return null
  })
  const ids = openaiModelIds(body, access.settings.provider)
  if (!ids) throw new AssistantError('provider')
  return ids
}

/** The identifiers of the models the chosen provider offers. */
export function listModels(access: ProviderAccess): Promise<string[]> {
  return access.settings.provider === 'anthropic' ? anthropicModels(access) : openaiModels(access)
}

/**
 * Resolves when the provider takes the key. Listing the models asks for a
 * valid key, except at OpenRouter, whose list is public: it is asked about
 * the key itself.
 */
export async function testKey(access: ProviderAccess): Promise<void> {
  if (access.settings.provider === 'openrouter') await sendOpenai(access, 'key')
  else await listModels(access)
}
