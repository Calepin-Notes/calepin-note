/**
 * A note in its own window (SPEC §8.10, desktop app). The window loads this
 * SPA on the route below, from the same origin as the main window: same
 * local database, same session, and the sync coordinated between windows as
 * between browser tabs (Web Locks, live queries across contexts).
 */

/** Path of the note window's route; the Rust side opens `<path>/<id>`. */
export const NOTE_WINDOW_PATH = '/note-window'

/** Name of the note window's route. */
export const NOTE_WINDOW_ROUTE = 'note-window'

/** The app's command that opens the window (desktop/src-tauri/src/note_window.rs). */
export const OPEN_NOTE_WINDOW_COMMAND = 'open_note_window'

/** Label of the main window (`MAIN_WINDOW` in desktop/scripts/tauri_config.mjs). */
export const MAIN_WINDOW_LABEL = 'main'

/** Calls a command of the native side. */
export type NativeInvoke = (command: string, args: Record<string, unknown>) => Promise<unknown>

/**
 * Asks the native side to open a note in its own window (a note already in
 * one comes to the front), or a new note when `noteId` is `null`.
 */
export async function openNoteWindow(invoke: NativeInvoke, noteId: string | null): Promise<void> {
  await invoke(OPEN_NOTE_WINDOW_COMMAND, { noteId })
}

/** The note id of the route's optional `:id` parameter; `null` for a new note. */
export function noteIdParam(param: string | string[] | undefined): string | null {
  const value = Array.isArray(param) ? param[0] : param
  return value ? value : null
}

/** Title of a note window: the note's, else the untitled label. */
export function noteWindowTitle(title: string | undefined, untitled: string): string {
  return title?.trim() || untitled
}
