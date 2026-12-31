import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { parseDismissedVersion } from '@/helpers/desktop_update'
import { useStoredRef } from '@/composables/useStoredRef'
import { useOnboardingStore } from './onboarding'
import { useTourStore } from './tour'
import { useWhatsNewStore } from './whats_new'

/**
 * Newer version of the app installed from the `.deb` (issue #284). Closing
 * the notice silences that version on this device (the installation is the
 * computer's, not the account's); the next version is announced again.
 */
export const useDesktopUpdateStore = defineStore('desktop_update', () => {
  const onboarding = useOnboardingStore()
  const tour = useTourStore()
  const whatsNew = useWhatsNewStore()

  /** The newer version the native side found; always `null` elsewhere than on a `.deb`. */
  const available = ref<string | null>(null)
  const dismissed = useStoredRef('desktop.dismissedUpdate', parseDismissedVersion)

  /** The version to announce now: never over the assistant, the tour or "What's new", which takes the same corner. */
  const announced = computed(() => {
    if (onboarding.open || tour.active || whatsNew.open || whatsNew.announced) return null
    return available.value === dismissed.value ? null : available.value
  })

  function dismiss(): void {
    dismissed.value = available.value
  }

  return { available, announced, dismiss }
})
