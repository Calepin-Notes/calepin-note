import type { UserFileName } from './user_files'

/**
 * The user's own `init.js` and `styles.css` (SPEC §8.10, issue #209), as
 * the SPA sees them: the native side (desktop/src-tauri/src/user_files.rs)
 * says where they go and which ones are there, opens their folder, and
 * serves them through its own scheme, the only place the webview's CSP lets
 * a script or a style sheet come from besides the app.
 */

/** Scheme of the native side (`SCHEME` in user_files.rs). */
export const USER_FILES_SCHEME = 'userfiles'

/** The app's commands (declared in desktop/src-tauri/build.rs). */
export const userFilesCommands = {
  info: 'user_files_info',
  openDir: 'user_files_open_dir',
} as const

export interface UserFilesInfo {
  /** The folder, as the system writes it. */
  dir: string
  init: boolean
  styles: boolean
}

export interface UserFilesNative {
  info(): Promise<UserFilesInfo>
  /** Opens the folder in the system's file manager, created if missing (main window only). */
  openDir(): Promise<void>
  /** Address of a file through the scheme (it differs between systems). */
  url(name: UserFileName): Promise<string>
}

/** Whether `value` is the answer of `user_files_info`. */
export function isUserFilesInfo(value: unknown): value is UserFilesInfo {
  if (typeof value !== 'object' || value === null) return false
  const { dir, init, styles } = value as Record<string, unknown>
  return typeof dir === 'string' && typeof init === 'boolean' && typeof styles === 'boolean'
}

/**
 * The Tauri APIs, loaded on demand. Used by main.ts behind the desktop mode
 * literal only, so the web bundle never holds them.
 */
export const tauriUserFiles: UserFilesNative = {
  async info() {
    const { invoke } = await import('@tauri-apps/api/core')
    const answer: unknown = await invoke(userFilesCommands.info)
    if (!isUserFilesInfo(answer)) throw new Error('unexpected answer of user_files_info')
    return answer
  },
  async openDir() {
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke(userFilesCommands.openDir)
  },
  async url(name) {
    const { convertFileSrc } = await import('@tauri-apps/api/core')
    return convertFileSrc(name, USER_FILES_SCHEME)
  },
}
