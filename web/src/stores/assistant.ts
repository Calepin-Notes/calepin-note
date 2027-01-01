import { computed, watch } from 'vue'
import { defineStore } from 'pinia'
import { mergeAssistantSettings, type AssistantAccountSettings } from '@calepin/shared'
import { useKeychainRef } from '@/composables/useKeychainRef'
import { useStoredRef } from '@/composables/useStoredRef'
import { AssistantError } from '@/helpers/assistant_errors'
import {
  accountPartOf,
  addressToConfirm,
  assistantReady,
  emptyAssistantKeys,
  providerBaseUrl,
  missingFromAccount,
  parseAssistantKeys,
  parseAssistantSettings,
  sameAccountSettings,
  shareableAddress,
  withAccountSettings,
  type AssistantProvider,
  type AssistantSettings,
} from '@/helpers/assistant_settings'
import { desktopKeychain } from '@/helpers/desktop_keychain'
import { declareAssistantProvider } from '@/helpers/desktop_provider'
import { preferenceKey } from '@/helpers/preferences'
import { useAuthStore } from './auth'
import { useLibraryStore } from './library'

/**
 * Settings of the inline AI assistant (SPEC §8.7, §9). The provider, the
 * models and the address of a custom service follow the account (issue
 * #134); an address changed on another device is used here only once
 * confirmed. The master switch and the keys stay on this device, per
 * account: a key never reaches our server. The web app keeps the keys in its storage; the desktop app in the system keychain
 * (issue #111), or in its storage when the system has none it can use.
 */
export const useAssistantStore = defineStore('assistant', () => {
  const library = useLibraryStore()
  const auth = useAuthStore()
  const key = (name: string) => () => preferenceKey(library.userId, name)

  /** What this device stored; its custom address is the one typed or confirmed here. */
  const deviceSettings = useStoredRef(key('assistant.settings'), parseAssistantSettings, { acrossTabs: true })
  const accountSettings = computed(() =>
    auth.user?.id === library.userId ? auth.user?.assistantSettings : null
  )
  const settings = computed(() => withAccountSettings(deviceSettings.value, accountSettings.value))
  /** Address of a custom service changed on another device, still to confirm here. */
  const unconfirmedAddress = computed(() => addressToConfirm(deviceSettings.value, accountSettings.value))
  const keychain = desktopKeychain()
  const keychainKeys = keychain
    ? useKeychainRef(() => library.userId, key('assistant.keys'), parseAssistantKeys, keychain)
    : null
  const keys =
    keychainKeys?.state ?? useStoredRef(key('assistant.keys'), parseAssistantKeys, { acrossTabs: true })

  /** Whether the keys are in the system keychain (desktop app) rather than in this browser's storage. */
  const keysInKeychain = computed(() => keychainKeys?.inKeychain.value ?? false)
  /** Switched on and configured: the editor offers the assistant. */
  const available = computed(
    () => assistantReady(settings.value, keys.value) && unconfirmedAddress.value === null
  )
  /** The base address the assistant's calls go under; none while it is off or to confirm. */
  const providerBase = computed(() =>
    settings.value.enabled && unconfirmedAddress.value === null ? providerBaseUrl(settings.value) : ''
  )

  // Native apps: the native side only sends calls under the declared base
  // (issue #205). Compared in place with a literal, as in desktopKeychain().
  if (import.meta.env.MODE === 'desktop' || import.meta.env.MODE === 'mobile') {
    watch(providerBase, (base) => void declareAssistantProvider(base), { immediate: true })
  }

  function update<K extends keyof AssistantSettings>(name: K, value: AssistantSettings[K]): void {
    const next = { ...settings.value, [name]: value }
    // Only typing an address confirms it: another change leaves the one to confirm as it is.
    const { customBaseUrl } = name === 'customBaseUrl' ? next : deviceSettings.value
    deviceSettings.value = { ...next, customBaseUrl }
    if (name === 'provider') record({ provider: next.provider })
    if (name === 'customBaseUrl') record({ customBaseUrl: shareableAddress(next.customBaseUrl) })
  }

  /** Records on the account the fields that change, and only those. */
  function record(change: AssistantAccountSettings): void {
    const account = accountSettings.value ?? {}
    if (!sameAccountSettings(account, mergeAssistantSettings(account, change))) {
      auth.updateAssistantSettings(change)
    }
  }

  /** « Use this address »: the one changed on another device is trusted here from now on. */
  function confirmAddress(): void {
    if (unconfirmedAddress.value === null) return
    deviceSettings.value = { ...deviceSettings.value, customBaseUrl: unconfirmedAddress.value }
  }

  /**
   * The settings a call to the provider uses. Refused while its address is to
   * confirm, even for a prompt opened before the change arrived.
   */
  function settingsForCall(): AssistantSettings {
    if (unconfirmedAddress.value !== null) throw new AssistantError('unconfirmed')
    return settings.value
  }

  /** Gives the account what was chosen on this device before the settings followed it (issue #134). */
  async function offerToAccount(): Promise<void> {
    const { userId } = library
    const own = accountPartOf(deviceSettings.value)
    if (userId && missingFromAccount(accountSettings.value, own)) {
      await auth.offerAssistantSettings(userId, own)
    }
  }

  function setModel(provider: AssistantProvider, value: string): void {
    update('models', { ...settings.value.models, [provider]: value })
    record({ models: { [provider]: value } })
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

  return {
    settings,
    keys,
    keysInKeychain,
    available,
    unconfirmedAddress,
    confirmAddress,
    settingsForCall,
    update,
    setModel,
    setKey,
    offerToAccount,
    forgetKeys,
  }
})
