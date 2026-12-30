import type { DesktopFileDrop, NativeEntry } from '@/helpers/desktop_file_drop'
import { isIgnoredPath, type DroppedFile, type SkippedFile } from '@/helpers/import_files'

/** What a drop holds: files with their paths, and what could not be read. */
export type DroppedItem = DroppedFile | SkippedFile

/** One dropped item: its entry (a file or a folder), or a file where the browser has no entries. */
type Picked = FileSystemEntry | File

/**
 * Items of a drop. Read at once: the browser empties the transfer as soon
 * as the event is over.
 */
function pickedItems(transfer: DataTransfer): Picked[] {
  return [...transfer.items]
    .filter((item) => item.kind === 'file')
    .map((item) => item.webkitGetAsEntry() ?? item.getAsFile())
    .filter((item) => item !== null)
}

function fileOf(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject))
}

/** Every entry of a folder: `readEntries` gives them by groups, then an empty one. */
async function childrenOf(folder: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = folder.createReader()
  const children: FileSystemEntry[] = []
  for (;;) {
    const group = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject)
    )
    if (group.length === 0) return children
    children.push(...group)
  }
}

async function readEntry(entry: FileSystemEntry, stripRoot: boolean): Promise<DroppedItem[]> {
  const path = entry.fullPath.replace(/^\/+/, '')
  // Hidden folders (`.git`…) may hold thousands of files: never opened.
  if (isIgnoredPath(path)) return []
  try {
    if (entry.isFile) return [{ file: await fileOf(entry as FileSystemFileEntry), path, stripRoot }]
    const items: DroppedItem[] = []
    // One after the other: a large folder never opens every file at once.
    for (const child of await childrenOf(entry as FileSystemDirectoryEntry)) {
      items.push(...(await readEntry(child, stripRoot)))
    }
    return items
  } catch {
    return [{ path, reason: 'unreadable' }]
  }
}

async function readPicked(picked: readonly Picked[]): Promise<DroppedItem[]> {
  // A folder dropped alone is like one chosen in the folder picker: its own
  // name makes no notebook. Dropped with something else, it tells them apart.
  const stripRoot = picked.length === 1
  const items: DroppedItem[] = []
  for (const item of picked) {
    if (item instanceof File) items.push({ file: item, path: item.name, stripRoot: false })
    else items.push(...(await readEntry(item, stripRoot && item.isDirectory)))
  }
  return items
}

/**
 * Files of a drop, folders read down to their last sub-folder (SPEC §8.8).
 * To be called during the `drop` event. Never rejects: what cannot be read
 * is listed as such.
 */
export function readDroppedItems(transfer: DataTransfer): Promise<DroppedItem[]> {
  return readPicked(pickedItems(transfer))
}

function nativeItem(entry: NativeEntry, native: DesktopFileDrop, alone: boolean): DroppedItem {
  const { path } = entry
  if (entry.kind !== 'file') return { path, reason: 'unreadable' }
  const { id, size, modified } = entry
  const file = { size, lastModified: modified, arrayBuffer: () => native.read(id) }
  return { file, path, stripRoot: alone && path.includes('/') }
}

/**
 * The same, for a drop whose files the browser hides (the desktop app on
 * Linux): the native side lists them, each one being read when needed.
 */
export async function readNativeItems(native: DesktopFileDrop): Promise<DroppedItem[]> {
  const entries = await native.take({ intoFolders: true })
  const alone = new Set(entries.map((entry) => entry.item)).size === 1
  return entries
    .filter((entry) => !isIgnoredPath(entry.path))
    .map((entry) => nativeItem(entry, native, alone))
}
