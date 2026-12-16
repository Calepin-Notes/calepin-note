import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  DEEP_LINK_NOTE_EVENT,
  TAKE_DEEP_LINK_NOTE_COMMAND,
  takeDeepLinkNote,
  type TakeDeepLinkNote,
} from '@/helpers/desktop_deep_link'
import { onNativeEvent, type NativeListen } from '@/helpers/desktop_tray'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'

/** What the composable needs of the native side. */
export interface DeepLinkNative {
  listen: NativeListen
  take: TakeDeepLinkNote
}

/** The Tauri APIs, loaded on demand: the web bundle never runs Tauri code. */
const tauriNative: DeepLinkNative = {
  async listen(event, handler) {
    const { listen } = await import('@tauri-apps/api/event')
    return listen(event, () => handler())
  },
  async take() {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke(TAKE_DEEP_LINK_NOTE_COMMAND)
  },
}

/**
 * Desktop app: a `calepin://note/<id>` link opens its note on the notes
 * screen (SPEC §8.10). Mounted with the signed-in layout of the main window
 * (HomePage): a link that arrived earlier (cold start, sign-in page) is
 * taken once the local library is open, a later one at once, from settings
 * too. A note this account does not have (deleted, another account's)
 * leaves the editor on its empty state, as any missing note does. No-op on
 * the web, unless `native` is given (tests).
 */
export function useDeepLinkNote(native: DeepLinkNative | null = null): void {
  // The mode is compared in place, with a literal: only then does the web
  // build drop the Tauri import (see main.ts).
  const source = native ?? (import.meta.env.MODE === 'desktop' ? tauriNative : null)
  if (!source) return
  const { listen, take: takeNative } = source
  const library = useLibraryStore()
  const navigation = useNavigationStore()
  const route = useRoute()
  const router = useRouter()

  function open(noteId: string): void {
    navigation.open(noteId)
    if (route.name !== 'home') void router.push({ name: 'home' })
  }

  /** Takes the waiting link once the library can show its note. */
  function take(): void {
    if (library.ready) void takeDeepLinkNote(takeNative, open)
  }

  let stop: (() => void) | null = null
  onMounted(() => {
    stop = onNativeEvent(listen, DEEP_LINK_NOTE_EVENT, take)
  })
  watch(() => library.ready, take, { immediate: true })
  onBeforeUnmount(() => stop?.())
}
