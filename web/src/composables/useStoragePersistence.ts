import { onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useStorageStore } from '@/stores/storage'

/**
 * Persistent storage state and space used on this device (settings page),
 * read again once mounted. The state lives in the storage store, so the
 * answer to the first-launch request shows up here when it settles.
 */
export function useStoragePersistence() {
  const store = useStorageStore()
  const { state, usage, requesting } = storeToRefs(store)

  onMounted(() => void store.refresh())

  return { state, usage, requesting, refresh: store.refresh, request: store.request }
}
