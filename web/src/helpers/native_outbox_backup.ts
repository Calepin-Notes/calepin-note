/**
 * The copy of the changes not sent yet that the phone app keeps in a file of
 * its own (SPEC §8.10 ter): the system may erase the storage of a web view,
 * never the app's files. One file per account
 * (desktop/src-tauri/src/outbox_backup.rs).
 */

/** The app's commands (declared in desktop/src-tauri/build.rs). */
export const outboxBackupCommands = {
  load: 'outbox_backup_load',
  save: 'outbox_backup_save',
  clear: 'outbox_backup_clear',
} as const

/** Where the copy of an account's queue is kept. */
export interface OutboxBackup {
  /** The saved copy, `null` when there is none. */
  load(userId: string): Promise<string | null>
  save(userId: string, value: string): Promise<void>
  /** Erases the copy; none saved is not an error. */
  clear(userId: string): Promise<void>
}

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>

async function invoke(command: string, args?: Record<string, unknown>): Promise<unknown> {
  const core = await import('@tauri-apps/api/core')
  return (core.invoke as Invoke)(command, args)
}

/** The Tauri commands, loaded on demand: the web bundle never runs Tauri code. */
export const tauriOutboxBackup: OutboxBackup = {
  async load(userId) {
    const saved = await invoke(outboxBackupCommands.load, { userId })
    return typeof saved === 'string' ? saved : null
  },
  async save(userId, value) {
    await invoke(outboxBackupCommands.save, { userId, value })
  },
  async clear(userId) {
    await invoke(outboxBackupCommands.clear, { userId })
  },
}

/**
 * The phone app's copy; `null` elsewhere. The mode is compared in place, with
 * a literal: only then does the web build drop the Tauri imports (see main.ts).
 */
export function nativeOutboxBackup(): OutboxBackup | null {
  return import.meta.env.MODE === 'mobile' ? tauriOutboxBackup : null
}
