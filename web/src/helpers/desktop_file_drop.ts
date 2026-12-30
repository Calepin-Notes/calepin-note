import { imageMimeType } from './import_images'
import { keyPlatform } from './key_display'

/**
 * Files dropped on the desktop app on Linux (SPEC §8.2, §8.8, issue #468).
 * WebKitGTK tells the page that something was dropped, never which files:
 * the native side (desktop/src-tauri/src/file_drop.rs) lists what the user
 * has just dropped on this window and reads it. A file is asked by the
 * number it was listed under; no path is ever sent.
 */

/** The app's commands (declared in desktop/src-tauri/build.rs). */
export const fileDropCommands = {
  take: 'take_dropped_files',
  read: 'read_dropped_file',
} as const

/** One thing found in a drop (`DroppedEntry` in file_drop.rs). */
export type NativeEntry = {
  /** Rank of the dropped item it comes from: a folder has many files. */
  item: number
  /** Path below what was dropped, its own name first. */
  path: string
} & ({ kind: 'file'; id: number; size: number; modified: number } | { kind: 'folder' | 'unreadable' })

export interface DesktopFileDrop {
  /** What was just dropped, once; folders are opened when `intoFolders`. To be asked as soon as the page gets the drop. */
  take(options: { intoFolders: boolean }): Promise<NativeEntry[]>
  /** Content of a listed file; rejects when it changed, is gone or is too large. */
  read(id: number): Promise<ArrayBuffer>
}

/** The Tauri APIs, loaded on demand: the web bundle never runs Tauri code. */
export const tauriFileDrop: DesktopFileDrop = {
  async take({ intoFolders }) {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke<NativeEntry[]>(fileDropCommands.take, { intoFolders })
  },
  async read(id) {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke<ArrayBuffer>(fileDropCommands.read, { id })
  },
}

/**
 * The dropped files of the desktop app on Linux; `null` elsewhere, where the
 * page gets the files itself. The mode is compared in place, with a literal:
 * only then does the web build drop the Tauri imports (see main.ts).
 */
export function desktopFileDrop(): DesktopFileDrop | null {
  return import.meta.env.MODE === 'desktop' && keyPlatform(navigator) === 'linux' ? tauriFileDrop : null
}

async function imageFile(entry: NativeEntry, native: DesktopFileDrop, type: string): Promise<File> {
  // An empty image is refused as one that cannot be read, under its name.
  const content = entry.kind === 'file' ? await native.read(entry.id).catch(() => null) : null
  return new File(content ? [content] : [], entry.path, { type })
}

/**
 * Files of a drop to hand to the editor: the images, or, when there is none,
 * every file or folder by its name alone, so that the app can say it is not
 * an image (`attachableFilesOf`). Only images are read.
 */
export async function nativeImageFiles(native: DesktopFileDrop): Promise<File[]> {
  const entries = await native.take({ intoFolders: false }).catch(() => [])
  const images = entries.filter((entry) => entry.kind !== 'folder' && imageMimeType(entry.path) !== '')
  if (images.length === 0) return entries.map((entry) => new File([], entry.path))
  const files: File[] = []
  // One after the other: large photos never cross all at once.
  for (const entry of images) files.push(await imageFile(entry, native, imageMimeType(entry.path)))
  return files
}
