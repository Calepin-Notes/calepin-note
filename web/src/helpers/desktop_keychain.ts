/**
 * The AI assistant's provider keys in the system keychain (SPEC §8.10,
 * issue #111), as the SPA sees it: the desktop app keeps one keychain item
 * per account (desktop/src-tauri/src/assistant_keys.rs). The web app keeps
 * them in its storage.
 */

/** The app's commands (declared in desktop/src-tauri/build.rs). */
export const assistantKeysCommands = {
  load: 'assistant_keys_load',
  save: 'assistant_keys_save',
  clear: 'assistant_keys_clear',
} as const

/** What every command rejects with when the system has no keychain the app can use. */
export const NO_KEYCHAIN = 'no_keychain'

/** Where the keys of an account are kept, as a JSON object. */
export interface Keychain {
  /** The saved keys of `userId`, `null` when there are none. */
  load(userId: string): Promise<string | null>
  save(userId: string, value: string): Promise<void>
  /** Forgets the keys of `userId`; none saved is not an error. */
  clear(userId: string): Promise<void>
}

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>

async function invoke(command: string, args?: Record<string, unknown>): Promise<unknown> {
  const core = await import('@tauri-apps/api/core')
  return (core.invoke as Invoke)(command, args)
}

/** The Tauri commands, loaded on demand: the web bundle never runs Tauri code. */
export const tauriKeychain: Keychain = {
  async load(userId) {
    const saved = await invoke(assistantKeysCommands.load, { userId })
    return typeof saved === 'string' ? saved : null
  },
  async save(userId, value) {
    await invoke(assistantKeysCommands.save, { userId, value })
  },
  async clear(userId) {
    await invoke(assistantKeysCommands.clear, { userId })
  },
}

/**
 * The keychain of the desktop or phone app; `null` in the web build. The mode is
 * compared in place, with a literal: only then does the web build drop the
 * Tauri imports (see main.ts).
 */
export function desktopKeychain(): Keychain | null {
  return import.meta.env.MODE === 'desktop' || import.meta.env.MODE === 'mobile' ? tauriKeychain : null
}
