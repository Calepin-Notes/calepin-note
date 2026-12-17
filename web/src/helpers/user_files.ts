/**
 * The user's own `init.js` and `styles.css` in the desktop app (SPEC
 * §8.10, issue #209): read at startup from the app's folder when the user
 * turned them on (off by default: `init.js` runs with the app's full access).
 */

/** The two files, as the native side serves them (src-tauri/src/user_files.rs). */
export const userFileNames = ['styles.css', 'init.js'] as const
export type UserFileName = (typeof userFileNames)[number]

/**
 * Name of the stored switch. One per device, not per account: the files are
 * read before anyone signs in, and they are the device's.
 */
export const userFilesSettingName = 'desktop.userFiles'

/** What became of a file at startup. */
export type UserFileState =
  | { kind: 'off' }
  | { kind: 'pending' }
  | { kind: 'missing' }
  | { kind: 'loaded' }
  | { kind: 'failed'; message: string | null }

/** Whether the stored switch is on; anything but `true` is off. */
export function parseUserFilesEnabled(raw: string | null): boolean {
  try {
    return JSON.parse(raw ?? 'null') === true
  } catch {
    return false
  }
}

/** The switch as stored on this device (read before the app mounts). */
export function readUserFilesEnabled(storage: Pick<Storage, 'getItem'>): boolean {
  try {
    return parseUserFilesEnabled(storage.getItem(userFilesSettingName))
  } catch {
    return false
  }
}

/** The message of whatever `init.js` threw, for the settings. */
export function userFileErrorMessage(error: unknown): string | null {
  if (error instanceof Error) return error.message || error.name
  if (typeof error === 'string') return error || null
  return null
}

/** State of `styles.css`: there or not, then whether its sheet loaded. */
export function stylesFileState(present: boolean, loaded: boolean): UserFileState {
  if (!present) return { kind: 'missing' }
  return loaded ? { kind: 'loaded' } : { kind: 'failed', message: null }
}

/** i18n key (under `settings.userFiles.state`) and parameters telling a file's state. */
export function userFileStateLabel(state: UserFileState): { key: string; params: Record<string, string> } {
  if (state.kind === 'failed' && state.message)
    return { key: 'failedWith', params: { message: state.message } }
  return { key: state.kind, params: {} }
}
