import { MAIN_WINDOW_LABEL, openNoteWindow } from './note_window'

/**
 * The native windows of the desktop app, for the SPA: open a note in its
 * own window, name or close the current one. `null` on the web.
 */
export interface DesktopWindows {
  /** Opens `noteId` in its own window, or a new note (`null`). */
  openNote(noteId: string | null): Promise<void>
  /** Whether this webview is the main window (not a note window). */
  isMain(): Promise<boolean>
  /** Title of the current window (the note's). */
  setTitle(title: string): Promise<void>
  /** Closes the current window. */
  close(): Promise<void>
}

/** The Tauri APIs, loaded on demand: the web bundle never runs Tauri code. */
export const tauriWindows: DesktopWindows = {
  async openNote(noteId) {
    const { invoke } = await import('@tauri-apps/api/core')
    await openNoteWindow(invoke, noteId)
  },
  async isMain() {
    const { getCurrentWindow } = await import('@tauri-apps/api/window')
    return getCurrentWindow().label === MAIN_WINDOW_LABEL
  },
  async setTitle(title) {
    const { getCurrentWindow } = await import('@tauri-apps/api/window')
    await getCurrentWindow().setTitle(title)
  },
  async close() {
    const { getCurrentWindow } = await import('@tauri-apps/api/window')
    await getCurrentWindow().close()
  },
}

/**
 * The windows of the desktop app; `null` in the web build. The mode is
 * compared in place, with a literal: only then does the web build drop the
 * Tauri imports (see main.ts).
 */
export function desktopWindows(): DesktopWindows | null {
  return import.meta.env.MODE === 'desktop' ? tauriWindows : null
}
