import { computed } from 'vue'
import { defineStore } from 'pinia'
import { validate as isUuid } from 'uuid'
import { isSamePrompt, sortPrompts } from '@/helpers/assistant_prompt_records'
import { cleanPrompt, parseCustomPrompts, promptLimits, type CustomPrompt } from '@/helpers/assistant_prompts'
import { nowIso } from '@/helpers/clock'
import { buildAssistantPrompt, touch } from '@/helpers/entities'
import { preferenceKey } from '@/helpers/preferences'
import { useLibraryStore } from './library'

/**
 * The user's own prompts for the AI assistant (SPEC §8.7, §9): the synced
 * `assistant_prompts` entity, so they follow the account and work offline.
 */
export const useAssistantPromptsStore = defineStore('assistantPrompts', () => {
  const library = useLibraryStore()

  const all = computed(() => sortPrompts(library.assistantPrompts))
  /** Prompts brought by several devices may exceed the limit: they are kept, none can be added. */
  const canAdd = computed(() => all.value.length < promptLimits.count)

  /** Adds a prompt, or replaces the one with this id. Blank ones are ignored. */
  async function save({ id, ...input }: Omit<CustomPrompt, 'id'> & { id?: string }): Promise<void> {
    const text = cleanPrompt(input)
    if (!text) return
    const context = library.newContext()
    await library.transact(async (tx) => {
      const live = await tx.all('assistant_prompts')
      const current = live.find((prompt) => prompt.id === id)
      // Deleted from another device meanwhile: saving does not bring it back.
      if (id ? !current : live.length >= promptLimits.count) return
      const record = current ? touch(current, text, context.now) : buildAssistantPrompt(context, text)
      await tx.put([{ entity: 'assistant_prompts', record }])
    })
  }

  async function remove(id: string): Promise<void> {
    await library.transact(async (tx) => {
      const prompt = await tx.get('assistant_prompts', id)
      if (!prompt) return
      const now = nowIso()
      await tx.put([{ entity: 'assistant_prompts', record: touch(prompt, { deleted_at: now }, now) }])
    })
  }

  /** Writes the prompts of the device the account does not have; ids already known, deleted ones included, are left alone. */
  async function addMissing(kept: readonly CustomPrompt[]): Promise<void> {
    await library.transact(async (tx) => {
      const live = await tx.all('assistant_prompts')
      const deleted = await tx.deletedIds(
        'assistant_prompts',
        kept.map(({ id }) => id)
      )
      const known = new Set([...deleted, ...live.map(({ id }) => id)])
      const missing = kept.filter(
        (prompt) => !known.has(prompt.id) && !live.some((other) => isSamePrompt(other, prompt))
      )
      const records = missing.map((prompt) => {
        const context = library.newContext()
        return buildAssistantPrompt({ ...context, id: isUuid(prompt.id) ? prompt.id : context.id }, prompt)
      })
      await tx.put(records.map((record) => ({ entity: 'assistant_prompts' as const, record })))
    })
  }

  /**
   * Prompts used to stay in the storage of the device (before issue #134):
   * brings them into the account when the library opens, then forgets that
   * copy. Safe to run again: it is only forgotten once written, and what
   * was written is recognized.
   */
  async function importFromDevice(): Promise<void> {
    const key = preferenceKey(library.userId, 'assistant.prompts')
    const kept = parseCustomPrompts(localStorage.getItem(key))
    if (kept.length > 0) await addMissing(kept)
    localStorage.removeItem(key)
  }

  return { all, canAdd, save, remove, importFromDevice }
})
