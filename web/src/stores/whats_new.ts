import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { appVersion } from '@/helpers/app_version'
import { releaseToAnnounce, releasesUpTo, startsWithThisVersion } from '@/helpers/whats_new'
import { whatsNewReleases } from '@/whats_new/releases'
import { useAuthStore } from './auth'
import { useOnboardingStore } from './onboarding'
import { useTourStore } from './tour'

/**
 * "What's new" (SPEC §8.9): after an update, one discreet notice on the
 * notes screen until it is closed or its news opened, on any device of the
 * account; the news open again from the help.
 */
export const useWhatsNewStore = defineStore('whats_new', () => {
  const auth = useAuthStore()
  const onboarding = useOnboardingStore()
  const tour = useTourStore()

  /** Whether the dialog with the news is shown. */
  const open = ref(false)
  const releases = computed(() => releasesUpTo(whatsNewReleases, appVersion))

  /** The release to announce now: never over the assistant, the tour or the news themselves. */
  const announced = computed(() => {
    const user = auth.user
    if (!user || startsWithThisVersion(user)) return null
    if (open.value || onboarding.open || tour.active) return null
    return releaseToAnnounce(whatsNewReleases, appVersion, user.lastSeenVersion ?? null)
  })

  /** Records the running version, when it holds news the account has not seen. */
  function markSeen(): void {
    const user = auth.user
    if (!user || !releaseToAnnounce(whatsNewReleases, appVersion, user.lastSeenVersion ?? null)) return
    if (appVersion) auth.recordSeenVersion(appVersion)
  }

  /** A new account starts from the running version: past releases are never announced to it. */
  function start(): void {
    if (appVersion && auth.user && startsWithThisVersion(auth.user)) auth.recordSeenVersion(appVersion)
  }

  function show(): void {
    markSeen()
    open.value = true
  }

  // Sign-out or another account: its news close with it.
  watch(
    () => auth.user?.id,
    () => (open.value = false)
  )

  return { open, releases, announced, start, show, markSeen }
})
