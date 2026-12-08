import { ref } from 'vue'
import { defineStore } from 'pinia'
import {
  readPersistence,
  readStorageUsage,
  requestPersistence,
  requestPersistenceOnce,
  storageManager,
  type PersistenceState,
  type StorageUsage,
} from '@/helpers/storage_persistence'

/**
 * Persistent storage of this device (SPEC §7), shared by the first-launch
 * request (signed-in layout) and the settings page: the page shows the
 * answer as soon as the request settles, even when opened while it runs.
 * `state` is null until read; `usage` null when the browser does not say.
 */
export const useStorageStore = defineStore('storage', () => {
  const state = ref<PersistenceState | null>(null)
  const usage = ref<StorageUsage | null>(null)
  const requesting = ref(false)
  /** First-launch request in flight: a refresh waits for its answer. */
  let firstLaunch: Promise<void> | null = null

  async function refresh(): Promise<void> {
    if (firstLaunch) await firstLaunch
    const storage = storageManager()
    const [persistence, estimate] = await Promise.all([readPersistence(storage), readStorageUsage(storage)])
    state.value = persistence
    usage.value = estimate
  }

  /**
   * Effect only: asks once per device (first launch). Never rejects: when
   * the flags cannot be read (localStorage blocked), the state is read
   * without asking.
   */
  async function askOnFirstLaunch(): Promise<void> {
    const storage = storageManager()
    try {
      state.value = await requestPersistenceOnce(storage, localStorage)
    } catch {
      state.value = await readPersistence(storage)
    }
    usage.value = await readStorageUsage(storage)
  }

  function requestOnFirstLaunch(): Promise<void> {
    firstLaunch ??= askOnFirstLaunch().finally(() => (firstLaunch = null))
    return firstLaunch
  }

  /** Asks the browser again (after a refusal), then shows the answer. */
  async function request(): Promise<void> {
    requesting.value = true
    try {
      state.value = await requestPersistence(storageManager())
      usage.value = await readStorageUsage(storageManager())
    } finally {
      requesting.value = false
    }
  }

  return { state, usage, requesting, refresh, request, requestOnFirstLaunch }
})
