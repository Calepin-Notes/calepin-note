import { onScopeDispose, ref, watch, type Ref } from 'vue'
import { isAnnouncedState, type SyncState } from '@/helpers/sync_status'

/** How long a trouble must last before it is announced. */
export const announcementDelayMs = 1_000

/**
 * Text of the sync indicator's live region: the state label once the
 * state has been offline or error for `delay` (a short blip is not read
 * out), and empty otherwise, so routine changes (pending count, synced)
 * are never announced.
 */
export function useSyncAnnouncement(state: Ref<SyncState>, label: Ref<string>, delay = announcementDelayMs) {
  const announcement = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined

  watch(
    [state, label],
    ([current, text]) => {
      clearTimeout(timer)
      if (!isAnnouncedState(current)) {
        announcement.value = ''
        return
      }
      timer = setTimeout(() => (announcement.value = text), delay)
    },
    { immediate: true }
  )
  onScopeDispose(() => clearTimeout(timer))

  return announcement
}
