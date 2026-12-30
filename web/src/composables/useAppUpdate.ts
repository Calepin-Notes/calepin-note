import { computed, onScopeDispose, ref } from 'vue'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { onLoadFailed } from '@/helpers/load_with_retry'
import { useLibraryStore } from '@/stores/library'

/** How often a long-lived tab asks the server for a new version. */
export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000

/**
 * New versions of the app (service worker in "prompt" mode): never reloads
 * on its own while the user types. `reload` saves the open draft, then
 * activates the waiting worker, then reloads this tab. The other tabs stay
 * open and only say so (`updatedElsewhere`, issue #26): the user may be typing
 * there. The files of the old version are gone by then; a part of the app that
 * cannot load (`partMissing`) asks for a reload too.
 * A draft that cannot be saved stops the reload (the edits stay in this
 * tab): `failed` tells the banner, which stays so the user can try again.
 */
export function useAppUpdate() {
  const library = useLibraryStore()
  const reloading = ref(false)
  const failed = ref(false)
  /** The new version runs the page's requests now, activated from this tab or another. */
  const activated = ref(false)
  /** Activated from this tab. */
  const requested = ref(false)
  const updatedElsewhere = computed(() => activated.value && !requested.value)
  const partMissing = ref(false)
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

  /** A new version took over: only the tab that asked for it reloads. */
  function onActivated(): void {
    if (activated.value) return
    activated.value = true
    if (requested.value) void reloadPage()
  }

  // Told by the browser itself: the plugin says nothing to a tab opened
  // before the very first worker. That first one taking over is no update.
  const workers = 'serviceWorker' in navigator ? navigator.serviceWorker : null
  let controlled = Boolean(workers?.controller)
  function onControllerChange(): void {
    if (controlled) onActivated()
    controlled = true
  }
  workers?.addEventListener('controllerchange', onControllerChange)

  // Offline, a missing file means no service worker: a reload would lose the app.
  const stopListening = onLoadFailed(() => {
    if (navigator.onLine) partMissing.value = true
  })

  /** Effect only: a tab left open finds new versions without a navigation. */
  function checkPeriodically(_url: string, registration: ServiceWorkerRegistration | undefined): void {
    if (!registration) return
    clearInterval(timer)
    timer = setInterval(() => {
      if (navigator.onLine) registration.update().catch(() => undefined)
    }, UPDATE_CHECK_INTERVAL_MS)
  }

  const { needRefresh, offlineReady, updateServiceWorker } = useRegisterSW({
    onNeedReload: onActivated,
    onRegisteredSW: checkPeriodically,
  })

  /** Never rejects: a failure shows in the banner, which stays. */
  async function reload(): Promise<void> {
    reloading.value = true
    try {
      if (activated.value || !needRefresh.value) return await reloadPage()
      if (!(await savedDrafts())) return
      requested.value = true
      await updateServiceWorker()
    } catch {
      failed.value = true
    } finally {
      reloading.value = false
    }
  }

  function dismissOfflineReady(): void {
    offlineReady.value = false
  }

  onScopeDispose(() => {
    clearInterval(timer)
    workers?.removeEventListener('controllerchange', onControllerChange)
    stopListening()
  })

  return {
    needRefresh,
    offlineReady,
    updatedElsewhere,
    partMissing,
    reloading,
    failed,
    reload,
    dismissOfflineReady,
  }
}
