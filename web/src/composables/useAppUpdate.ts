import { onScopeDispose, ref } from 'vue'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { useLibraryStore } from '@/stores/library'

/** How often a long-lived tab asks the server for a new version. */
export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000

/**
 * New versions of the app (service worker in "prompt" mode): never reloads
 * on its own while the user types. `reload` saves the open draft, then
 * activates the waiting worker, which reloads every tab of the app (each
 * saving its own draft first: an old tab could not load the new chunks).
 * A draft that cannot be saved stops the reload (the edits stay in this
 * tab): `failed` tells the banner, which stays so the user can try again.
 */
export function useAppUpdate() {
  const library = useLibraryStore()
  const reloading = ref(false)
  const failed = ref(false)
  let timer: ReturnType<typeof setInterval> | undefined

  /** Saves pending drafts; false (and `failed` set) when that failed. */
  async function savedDrafts(): Promise<boolean> {
    failed.value = false
    try {
      await library.flushPending()
      return true
    } catch {
      failed.value = true
      return false
    }
  }

  /** Effect only: reloads on the new version once the drafts are saved, never before. */
  async function reloadPage(): Promise<void> {
    if (await savedDrafts()) window.location.reload()
  }

  /** Effect only: a tab left open finds new versions without a navigation. */
  function checkPeriodically(_url: string, registration: ServiceWorkerRegistration | undefined): void {
    if (!registration) return
    clearInterval(timer)
    timer = setInterval(() => {
      if (navigator.onLine) registration.update().catch(() => undefined)
    }, UPDATE_CHECK_INTERVAL_MS)
  }

  const { needRefresh, offlineReady, updateServiceWorker } = useRegisterSW({
    onNeedReload: () => void reloadPage(),
    onRegisteredSW: checkPeriodically,
  })

  /** Never rejects: a failure shows in the banner, which stays. */
  async function reload(): Promise<void> {
    reloading.value = true
    try {
      if (await savedDrafts()) await updateServiceWorker()
    } catch {
      failed.value = true
    } finally {
      reloading.value = false
    }
  }

  function dismissOfflineReady(): void {
    offlineReady.value = false
  }

  onScopeDispose(() => clearInterval(timer))

  return { needRefresh, offlineReady, reloading, failed, reload, dismissOfflineReady }
}
