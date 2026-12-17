import { onBeforeUnmount, onMounted } from 'vue'
import { onTrayNewNote, runTrayNewNote, type NativeListen } from '@/helpers/desktop_tray'
import { useCommands } from './useCommands'

/** The Tauri event API, loaded on demand: the web bundle never runs Tauri code. */
const tauriListen: NativeListen = async (event, handler) => {
  const { listen } = await import('@tauri-apps/api/event')
  return listen(event, () => handler())
}

/**
 * Desktop app: the tray's "New note" item creates a note, like the
 * `note.new` shortcut. Mounted with the notes screen (AppShell): elsewhere
 * the item only brings the window back. No-op on the web, unless a
 * `listen` is given (tests).
 */
export function useTrayNewNote(listen: NativeListen | null = null): void {
  // The mode is compared in place, with a literal: only then does the web
  // build drop the Tauri import (see main.ts).
  const subscribe = listen ?? (import.meta.env.MODE === 'desktop' ? tauriListen : null)
  if (!subscribe) return
  const { app, isEnabled } = useCommands()
  let stop: (() => void) | null = null
  onMounted(() => {
    stop = onTrayNewNote(subscribe, () => runTrayNewNote(app.value, isEnabled))
  })
  onBeforeUnmount(() => stop?.())
}
