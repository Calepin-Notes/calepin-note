import type { UnzipFileInfo } from 'fflate'
import {
  classifyImportFile,
  maxArchiveBytes,
  type NoteFileKind,
  type SkippedFile,
} from '@/helpers/import_files'
import { inflateWindows } from '@/helpers/import_archive'

/**
 * Note files of an imported ZIP (SPEC §8.8), such as the app's own
 * « Exporter tout ». fflate is loaded on first use, like for exports. The
 * archive is only listed at first; its note files are inflated a few at a
 * time when they are read, and only up to a total size: an archive built to
 * exhaust memory is not unpacked.
 */
export interface ZipEntry {
  path: string
  kind: NoteFileKind
  /** Inflates the entry (with its neighbours, kept until they are read). */
  read: () => Promise<Uint8Array>
}

export interface Unzipped {
  entries: ZipEntry[]
  skipped: SkippedFile[]
}

interface Listed {
  path: string
  kind: NoteFileKind
  size: number
}

function isNoteKind(kind: string): kind is NoteFileKind {
  return kind === 'markdown' || kind === 'html'
}

async function listNoteFiles(archive: Uint8Array, limit: number): Promise<{ listed: Listed[]; skipped: SkippedFile[] }> {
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
    const tooLarge = kind === 'tooLarge' || total + file.originalSize > limit
    if (isNoteKind(kind) && !tooLarge) {
      total += file.originalSize
      listed.push({ path: file.name, kind, size: file.originalSize })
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

export async function unzipNoteFiles(archive: Uint8Array, limit = maxArchiveBytes): Promise<Unzipped> {
  const { listed, skipped } = await listNoteFiles(archive, limit)
  const read = windowReader(archive, listed)
  const entries = listed.map(({ path, kind }) => ({ path, kind, read: () => read(path) }))
  return { entries, skipped }
}
