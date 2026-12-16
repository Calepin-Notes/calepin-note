import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { localApiFailure, type LocalApiFailure, type LocalApiNative } from '@/helpers/desktop_local_api'
import { localApiSettingsName, parseLocalApiSettings } from '@/helpers/local_api_settings'
import { preferenceKey } from '@/helpers/preferences'
import { useStoredRef } from '@/composables/useStoredRef'
import { useLibraryStore } from './library'

export type LocalApiState = 'stopped' | 'running' | 'failed'

/**
 * The desktop app's local HTTP server (SPEC §8.10): its settings (kept on
 * the device, per account, off by default), whether it runs, why it could
 * not start, and its token. It runs while the main window's signed-in
 * layout is mounted (`useLocalApi` attaches the native side) and the
 * setting is on. Unavailable on the web: nothing is attached.
 */
export const useLocalApiStore = defineStore('localApi', () => {
  const library = useLibraryStore()

  const settings = useStoredRef(
    () => preferenceKey(library.userId, localApiSettingsName),
    parseLocalApiSettings
  )
  const native = shallowRef<LocalApiNative | null>(null)
  const state = ref<LocalApiState>('stopped')
  const failure = ref<LocalApiFailure | null>(null)
  const token = ref<string | null>(null)
  /** Starts and stops run one after the other, never interleaved. */
  let queue: Promise<void> = Promise.resolve()

  const available = computed(() => native.value !== null)

  /** Brings the native server to the settings (on or off, on their port). */
  async function apply(): Promise<void> {
    const server = native.value
    if (!server) return
    if (!settings.value.enabled) {
      await server.stop()
      state.value = 'stopped'
      failure.value = null
      return
    }
    try {
      await server.start(settings.value.port)
      state.value = 'running'
      failure.value = null
    } catch (error) {
      state.value = 'failed'
      failure.value = localApiFailure(error)
    }
  }

  function sync(): Promise<void> {
    queue = queue.catch(() => undefined).then(apply)
    return queue
  }

  /** The native side is there (main window, signed in): the server follows the settings. */
  function attach(server: LocalApiNative): Promise<void> {
    native.value = server
    return sync()
  }

  /** Signed out (or the layout left): the server stops. */
  function detach(): Promise<void> {
    const server = native.value
    native.value = null
    state.value = 'stopped'
    failure.value = null
    token.value = null
    queue = queue.catch(() => undefined).then(async () => server?.stop())
    return queue
  }

  function setEnabled(enabled: boolean): Promise<void> {
    settings.value = { ...settings.value, enabled }
    return sync()
  }

  function setPort(port: number): Promise<void> {
    settings.value = { ...settings.value, port }
    return sync()
  }

  async function loadToken(): Promise<void> {
    if (native.value) token.value = await native.value.token()
  }

  /**
   * A new token, checked from the next request on. Refused: the server is
   * brought back to the settings, so the state shown is never stale, and
   * the error goes to the caller.
   */
  async function regenerateToken(): Promise<void> {
    if (!native.value) return
    try {
      token.value = await native.value.newToken()
    } catch (error) {
      await sync()
      throw error
    }
  }

  return {
    settings,
    state,
    failure,
    token,
    available,
    attach,
    detach,
    setEnabled,
    setPort,
    loadToken,
    regenerateToken,
  }
})
