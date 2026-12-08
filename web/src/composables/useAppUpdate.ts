import { ref } from 'vue'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { useLibraryStore } from '@/stores/library'

/** How often a long-lived tab asks the server for a new version. */
export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000

/**
 * New versions of the app (service worker in "prompt" mode): never reloads
 * on its own while the user types. `reload` saves the open draft, then
 * activates the waiting worker, which reloads every tab of the app (each
 * saving its own draft first: an old tab could not load the new chunks).
 */
export function useAppUpdate() {
  const library = useLibraryStore()
  const reloading = ref(false)

  /** Effect only: saves pending drafts, then reloads on the new version. */
  function reloadPage(): void {
    void library.flushPending().finally(() => window.location.reload())
  }

  /** Effect only: a tab left open finds new versions without a navigation. */
  function checkPeriodically(_url: string, registration: ServiceWorkerRegistration | undefined): void {
    if (!registration) return
    setInterval(() => {
      if (navigator.onLine) registration.update().catch(() => undefined)
    }, UPDATE_CHECK_INTERVAL_MS)
  }

  const { needRefresh, offlineReady, updateServiceWorker } = useRegisterSW({
    onNeedReload: reloadPage,
    onRegisteredSW: checkPeriodically,
  })

  async function reload(): Promise<void> {
    reloading.value = true
    await library.flushPending()
    await updateServiceWorker()
  }

  function dismissOfflineReady(): void {
    offlineReady.value = false
  }

  return { needRefresh, offlineReady, reloading, reload, dismissOfflineReady }
}
