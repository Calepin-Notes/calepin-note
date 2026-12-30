import type { AssistantPrompt } from '@calepin/shared'
import { touch } from './entities'

type PromptText = Pick<AssistantPrompt, 'name' | 'instruction'>

const textKey = ({ name, instruction }: PromptText) => JSON.stringify([name, instruction])

/** Whether two prompts do the same thing under the same name. */
export function isSamePrompt(a: PromptText, b: PromptText): boolean {
  return textKey(a) === textKey(b)
}

/** In the order they were created (ids are UUID v7, so they settle ties the same way everywhere). */
export function sortPrompts(prompts: readonly AssistantPrompt[]): AssistantPrompt[] {
  return prompts.toSorted((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
}

/**
 * Two devices may each bring the same prompt before their first sync: the
 * one with the smallest id is kept, so every device picks the same. Returns
 * the copies to write as deleted (docs/sync-protocol.md).
 */
export function duplicatePrompts(prompts: readonly AssistantPrompt[], now: string): AssistantPrompt[] {
  const live = prompts.filter((prompt) => prompt.deleted_at === null)
  return [...Map.groupBy(live, textKey).values()].flatMap((copies) =>
    copies
      .toSorted((a, b) => (a.id < b.id ? -1 : 1))
      .slice(1)
      .map((prompt) => touch(prompt, { deleted_at: now }, now))
  )
}
