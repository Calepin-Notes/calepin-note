import { onBeforeUnmount, onMounted } from 'vue'
import { onNativeEvent } from '@/helpers/desktop_tray'
import {
  AVAILABLE_PACKAGE_COMMAND,
  PACKAGE_EVENT,
  readAvailablePackage,
  type UpdateNative,
} from '@/helpers/desktop_update'
import { useDesktopUpdateStore } from '@/stores/desktop_update'

/** The Tauri APIs, loaded on demand: the web bundle never runs Tauri code. */
const tauriNative: UpdateNative = {
  async listen(event, handler) {
    const { listen } = await import('@tauri-apps/api/event')
    return listen(event, () => handler())
  },
  async available() {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke(AVAILABLE_PACKAGE_COMMAND)
  },
}

/**
 * Desktop app: learns that a newer `.deb` is out (issue #284), found before
 * the notes screen opened or while it is shown. No-op on the web, unless
 * `native` is given (tests).
 */
export function useAvailablePackage(native: UpdateNative | null = null): void {
  // The mode is compared in place, with a literal: only then does the web
  // build drop the Tauri import (see main.ts).
  const source = native ?? (import.meta.env.MODE === 'desktop' ? tauriNative : null)
  if (!source) return
  const { listen, available } = source
  const update = useDesktopUpdateStore()

  async function read(): Promise<void> {
    const version = await readAvailablePackage(available)
    if (version) update.available = version
  }

  let stop: (() => void) | null = null
  onMounted(() => {
    stop = onNativeEvent(listen, PACKAGE_EVENT, () => void read())
    void read()
  })
  onBeforeUnmount(() => stop?.())
}
