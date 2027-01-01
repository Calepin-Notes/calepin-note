import { encodeMessage } from '@/api/native_fetch'

/**
 * The copy of the changes not sent yet that the phone app keeps in a file of
 * its own (SPEC §8.10 ter): the system may erase the storage of a web view,
 * never the app's files. One file per account, and one per image still to
 * upload (issue #518)
 * (desktop/src-tauri/src/outbox_backup.rs).
 */

/** The app's commands (declared in desktop/src-tauri/build.rs). */
export const outboxBackupCommands = {
  load: 'outbox_backup_load',
  save: 'outbox_backup_save',
  clear: 'outbox_backup_clear',
  loadImage: 'outbox_backup_load_image',
  saveImage: 'outbox_backup_save_image',
  pruneImages: 'outbox_backup_prune_images',
} as const

/** Where the copy of an account's queue is kept. */
export interface OutboxBackup {
  /** The saved copy, `null` when there is none. */
  load(userId: string): Promise<string | null>
  save(userId: string, value: string): Promise<void>
  /** Erases the copy, images included; none saved is not an error. */
  clear(userId: string): Promise<void>
  /** The bytes of a saved image, `null` when it has no file. */
  loadImage(userId: string, id: string): Promise<ArrayBuffer | null>
  saveImage(userId: string, id: string, bytes: Uint8Array): Promise<void>
  /** Erases the images that are not in `keep`; gives those of `keep` that have a file. */
  pruneImages(userId: string, keep: string[]): Promise<string[]>
}

type Invoke = (command: string, args?: Record<string, unknown> | Uint8Array) => Promise<unknown>

async function invoke(command: string, args?: Record<string, unknown> | Uint8Array): Promise<unknown> {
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
  async loadImage(userId, id) {
    const bytes = await invoke(outboxBackupCommands.loadImage, { userId, id })
    return bytes instanceof ArrayBuffer && bytes.byteLength > 0 ? bytes : null
  },
  async saveImage(userId, id, bytes) {
    // One binary message: the bytes travel without JSON or base64.
    await invoke(outboxBackupCommands.saveImage, encodeMessage({ userId, id }, bytes))
  },
  async pruneImages(userId, keep) {
    return (await invoke(outboxBackupCommands.pruneImages, { userId, keep })) as string[]
  },
}

/**
 * The phone app's copy; `null` elsewhere. The mode is compared in place, with
 * a literal: only then does the web build drop the Tauri imports (see main.ts).
 */
export function nativeOutboxBackup(): OutboxBackup | null {
  return import.meta.env.MODE === 'mobile' ? tauriOutboxBackup : null
}
