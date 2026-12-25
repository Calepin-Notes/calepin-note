import { computed, onScopeDispose, ref, watch, type Ref } from 'vue'
import { isAnnouncedState, type SyncState } from '@/helpers/sync_status'

/** How long a trouble must last before it is announced. */
export const announcementDelayMs = 1_000

/**
 * Text of the sync indicator's live region: the state label once the
 * state has been offline or error for `delay` (a short blip is not read
 * out), and `trouble` (images the server refused; empty for none), so
 * routine changes (pending count, synced) are never announced. A trouble
 * that goes and comes back, as after a retry in vain, is announced again.
 */
export function useSyncAnnouncement(
  state: Ref<SyncState>,
  label: Ref<string>,
  trouble: Ref<string>,
  delay = announcementDelayMs
) {
  const announcement = ref('')
  const text = computed(() =>
    [isAnnouncedState(state.value) ? label.value : '', trouble.value].filter(Boolean).join(', ')
  )
  let timer: ReturnType<typeof setTimeout> | undefined

  watch(
    text,
    (current) => {
      clearTimeout(timer)
      if (!current) {
        announcement.value = ''
        return
      }
      timer = setTimeout(() => (announcement.value = current), delay)
    },
    { immediate: true }
  )
  onScopeDispose(() => clearTimeout(timer))

  return announcement
}
