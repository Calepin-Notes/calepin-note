import { watch, type Ref } from 'vue'
import type { AppCommand } from '@/commands/types'

/**
 * Desktop app, tray icon (SPEC §8.10). The menu is native: its labels come
 * from `locales/<locale>/desktop.json`, read by the Rust side, which only
 * needs to know the language the SPA shows. Its "New note" item emits this
 * event to the window (desktop/src-tauri/src/tray.rs), and so does the
 * quick-note global shortcut (desktop/src-tauri/src/shortcuts.rs).
 */
export const TRAY_NEW_NOTE_EVENT = 'tray:new-note'

/** Command the tray's "New note" item runs, as its keyboard shortcut does. */
export const TRAY_NEW_NOTE_COMMAND = 'note.new'

/**
 * Keeps the tray menu in the SPA's language, from now on. A failure leaves
 * the menu in its current language: nothing to tell the user. Returns the
 * function that stops following.
 */
export function followLocaleInTray(
  locale: Readonly<Ref<string>>,
  setTrayLocale: (locale: string) => Promise<unknown>
): () => void {
  return watch(
    locale,
    (value) => {
      setTrayLocale(value).catch(() => undefined)
    },
    { immediate: true }
  )
}

/**
 * Runs the "New note" command for the tray when it can run now (a notebook
 * to create it in, a view that allows new notes); otherwise the tray only
 * brought the window back.
 */
export function runTrayNewNote(
  commands: readonly AppCommand[],
  isEnabled: (command: AppCommand) => boolean
): void {
  const command = commands.find((candidate) => candidate.id === TRAY_NEW_NOTE_COMMAND)
  if (!command || !isEnabled(command)) return
  void command.run()
}

/** Subscribes to an event of the native side; resolves to the unsubscribe function. */
export type NativeListen = (event: string, handler: () => void) => Promise<() => void>

/**
 * Listens to an event of the native side. The subscription is asynchronous:
 * stopping before it is in place still unsubscribes once it is.
 */
export function onNativeEvent(listen: NativeListen, event: string, handler: () => void): () => void {
  let stopped = false
  let unlisten: (() => void) | null = null
  listen(event, handler)
    .then((stop) => {
      if (stopped) stop()
      else unlisten = stop
    })
    .catch(() => undefined)
  return () => {
    stopped = true
    unlisten?.()
    unlisten = null
  }
}

/** Listens to the tray's "New note" item. */
export function onTrayNewNote(listen: NativeListen, handler: () => void): () => void {
  return onNativeEvent(listen, TRAY_NEW_NOTE_EVENT, handler)
}
