import { onMounted, ref } from 'vue'
import {
  readPersistence,
  readStorageUsage,
  requestPersistence,
  storageManager,
  type PersistenceState,
  type StorageUsage,
} from '@/helpers/storage_persistence'

/**
 * Persistent storage state and space used on this device (settings page).
 * `state` is null until read; `usage` null when the browser does not say.
 */
export function useStoragePersistence() {
  const state = ref<PersistenceState | null>(null)
  const usage = ref<StorageUsage | null>(null)
  const requesting = ref(false)

  async function refresh(): Promise<void> {
    const storage = storageManager()
    const [persistence, estimate] = await Promise.all([readPersistence(storage), readStorageUsage(storage)])
    state.value = persistence
    usage.value = estimate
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

  onMounted(refresh)

  return { state, usage, requesting, refresh, request }
}
