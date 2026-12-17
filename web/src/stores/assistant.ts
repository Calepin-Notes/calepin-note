import { computed, watch } from 'vue'
import { defineStore } from 'pinia'
import { v7 as uuidv7 } from 'uuid'
import { useKeychainRef } from '@/composables/useKeychainRef'
import { useStoredRef } from '@/composables/useStoredRef'
import { parseCustomPrompts, promptLimits, type CustomPrompt } from '@/helpers/assistant_prompts'
import {
  assistantReady,
  emptyAssistantKeys,
  providerBaseUrl,
  parseAssistantKeys,
  parseAssistantSettings,
  type AssistantProvider,
  type AssistantSettings,
} from '@/helpers/assistant_settings'
import { desktopKeychain } from '@/helpers/desktop_keychain'
import { declareAssistantProvider } from '@/helpers/desktop_provider'
import { preferenceKey } from '@/helpers/preferences'
import { useLibraryStore } from './library'

/**
 * Settings of the inline AI assistant (SPEC §8.7, §9): the master switch,
 * the provider, the user's key and their own prompts. All of it stays on
 * this device, per account: the key never reaches our server. The web app
 * keeps the keys in its storage; the desktop app in the system keychain
 * (issue #111), or in its storage when the system has none it can use.
 */
export const useAssistantStore = defineStore('assistant', () => {
  const library = useLibraryStore()
  const key = (name: string) => () => preferenceKey(library.userId, name)

  const settings = useStoredRef(key('assistant.settings'), parseAssistantSettings)
  const keychain = desktopKeychain()
  const keychainKeys = keychain
    ? useKeychainRef(() => library.userId, key('assistant.keys'), parseAssistantKeys, keychain)
    : null
  const keys = keychainKeys?.state ?? useStoredRef(key('assistant.keys'), parseAssistantKeys)
  const prompts = useStoredRef(key('assistant.prompts'), parseCustomPrompts)

  /** Whether the keys are in the system keychain (desktop app) rather than in this browser's storage. */
  const keysInKeychain = computed(() => keychainKeys?.inKeychain.value ?? false)
  /** Switched on and configured: the editor offers the assistant. */
  const available = computed(() => assistantReady(settings.value, keys.value))
  const canAddPrompt = computed(() => prompts.value.length < promptLimits.count)
  /** The base address the assistant's calls go under; none while it is off. */
  const providerBase = computed(() => (settings.value.enabled ? providerBaseUrl(settings.value) : ''))

  // Desktop app: the native side only sends calls under the declared base
  // (issue #205). Compared in place with a literal, as in desktopKeychain().
  if (import.meta.env.MODE === 'desktop') {
    watch(providerBase, (base) => void declareAssistantProvider(base), { immediate: true })
  }

  function update<K extends keyof AssistantSettings>(name: K, value: AssistantSettings[K]): void {
    settings.value = { ...settings.value, [name]: value }
  }

  function setModel(provider: AssistantProvider, value: string): void {
    update('models', { ...settings.value.models, [provider]: value })
  }

  function setKey(provider: AssistantProvider, value: string): void {
    keys.value = { ...keys.value, [provider]: value }
  }

  /**
   * Erases the keys from this device (sign-out with local data erased). The
   * stored entry goes at once: the account's storage key is about to change.
   */
  function forgetKeys(): void {
    if (keychainKeys) return keychainKeys.forget()
    localStorage.removeItem(key('assistant.keys')())
    keys.value = { ...emptyAssistantKeys }
  }

  /** Adds a prompt, or replaces the one with the same id. Blank ones are ignored. */
  function savePrompt(prompt: Omit<CustomPrompt, 'id'> & { id?: string }): void {
    const name = prompt.name.trim().slice(0, promptLimits.name)
    const instruction = prompt.instruction.trim().slice(0, promptLimits.instruction)
    if (name === '' || instruction === '') return
    const existing = prompts.value.some(({ id }) => id === prompt.id)
    if (existing) {
      prompts.value = prompts.value.map((item) =>
        item.id === prompt.id ? { ...item, name, instruction } : item
      )
      return
    }
    if (canAddPrompt.value) prompts.value = [...prompts.value, { id: uuidv7(), name, instruction }]
  }

  function removePrompt(id: string): void {
    prompts.value = prompts.value.filter((prompt) => prompt.id !== id)
  }

  return {
    settings,
    keys,
    keysInKeychain,
    prompts,
    available,
    canAddPrompt,
    update,
    setModel,
    setKey,
    forgetKeys,
    savePrompt,
    removePrompt,
  }
})
