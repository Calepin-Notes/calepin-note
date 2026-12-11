import type { UnzipFileInfo } from 'fflate'
import {
  classifyImportFile,
  maxArchiveBytes,
  maxImportFileBytes,
  type NoteFileKind,
  type SkippedFile,
} from '@/helpers/import_files'
import { inflateWindows } from '@/helpers/import_archive'
import { namedImageFile, type IndexedImage } from '@/helpers/import_images'

/**
 * Note files of an imported ZIP (SPEC §8.8), such as the app's own
 * « Exporter tout », and the image files beside them. fflate is loaded on
 * first use, like for exports. The archive is only listed at first; its
 * files are inflated a few at a time when they are read, and only up to a
 * total size: an archive built to exhaust memory is not unpacked.
 */
export interface ZipEntry {
  path: string
  kind: NoteFileKind
  /** Inflates the entry (with its neighbours, kept until they are read). */
  read: () => Promise<Uint8Array>
}

export interface Unzipped {
  entries: ZipEntry[]
  /** Image files, read when a note shows them. */
  images: IndexedImage[]
  skipped: SkippedFile[]
}

interface Listed {
  path: string
  kind: NoteFileKind | 'image'
  size: number
  /** Not inflated: too large by itself, or past the budget of the archive. */
  tooLarge: boolean
}

interface Listing {
  listed: Listed[]
  skipped: SkippedFile[]
}

function isNoteKind(kind: string): kind is NoteFileKind {
  return kind === 'markdown' || kind === 'html'
}

async function listFiles(archive: Uint8Array, limit: number): Promise<Listing> {
  const { unzipSync } = await import('fflate')
  const listed: Listed[] = []
  const skipped: SkippedFile[] = []
  let total = 0
  // Called once per entry and always refusing it: nothing is inflated, the
  // entries are only listed. An effect per entry is the library's contract.
  const list = (file: UnzipFileInfo): boolean => {
    if (file.name.endsWith('/')) return false
    const kind = classifyImportFile(file.name, file.originalSize)
    if (kind === 'ignored') return false
    const readable = isNoteKind(kind) || kind === 'image'
    const oversizedImage = kind === 'image' && file.originalSize > maxImportFileBytes
    const tooLarge = kind === 'tooLarge' || oversizedImage || total + file.originalSize > limit
    if (readable && !tooLarge) total += file.originalSize
    if (kind === 'image' || (readable && !tooLarge)) {
      listed.push({ path: file.name, kind, size: file.originalSize, tooLarge })
    } else {
      skipped.push({ path: file.name, reason: tooLarge ? 'tooLarge' : 'unsupported' })
    }
    return false
  }
  unzipSync(archive, { filter: list })
  return { listed, skipped }
}

/** Reads entries by path, inflating one window of the archive at a time. */
function windowReader(archive: Uint8Array, listed: readonly Listed[]): (path: string) => Promise<Uint8Array> {
  const windows = inflateWindows(listed)
  const windowOf = new Map(windows.flatMap((paths, index) => paths.map((path) => [path, index] as const)))
  let inflated = new Map<string, Uint8Array>()
  return async (path) => {
    if (!inflated.has(path)) {
      const wanted = new Set(windows[windowOf.get(path) ?? -1] ?? [path])
      const { unzipSync } = await import('fflate')
      inflated = new Map(Object.entries(unzipSync(archive, { filter: (file) => wanted.has(file.name) })))
    }
    const bytes = inflated.get(path)
    if (!bytes) throw new Error(`Missing archive entry: ${path}`)
    inflated.delete(path)
    return bytes
  }
}

/**
 * Images of the archive, inflated apart from the notes (their own windows):
 * the images of a note sit together, and are read after the notes of a batch.
 */
function archiveImages(archive: Uint8Array, listed: readonly Listed[]): IndexedImage[] {
  const read = windowReader(
    archive,
    listed.filter((entry) => !entry.tooLarge)
  )
  return listed.map(({ path, size, tooLarge }) => ({
    path,
    size,
    tooLarge,
    file: async () => {
      if (tooLarge) throw new Error(`Archive entry too large: ${path}`)
      return namedImageFile((await read(path)) as Uint8Array<ArrayBuffer>, path)
    },
  }))
}

export async function unzipNoteFiles(archive: Uint8Array, limit = maxArchiveBytes): Promise<Unzipped> {
  const { listed, skipped } = await listFiles(archive, limit)
  const read = windowReader(
    archive,
    listed.filter((entry) => isNoteKind(entry.kind))
  )
  const entries = listed.flatMap(({ path, kind }) =>
    isNoteKind(kind) ? [{ path, kind, read: () => read(path) }] : []
  )
  const images = archiveImages(
    archive,
    listed.filter((entry) => entry.kind === 'image')
  )
  return { entries, images, skipped }
}
