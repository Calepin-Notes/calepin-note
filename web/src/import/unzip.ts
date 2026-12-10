import type { UnzipFileInfo } from 'fflate'
import { classifyImportFile, type NoteFileKind, type SkippedFile } from '@/helpers/import_files'

/**
 * Note files of an imported ZIP (SPEC §8.8), such as the app's own
 * « Exporter tout ». fflate is loaded on first use, like for exports. Only
 * note files are inflated, and only up to a total size: an archive built
 * to exhaust memory is not unpacked.
 */
export interface ZipEntry {
  path: string
  kind: NoteFileKind
  bytes: Uint8Array
}

export interface Unzipped {
  entries: ZipEntry[]
  skipped: SkippedFile[]
}

/** Most bytes inflated from one archive. */
export const maxArchiveBytes = 500 * 1024 * 1024

function isNoteKind(kind: string): kind is NoteFileKind {
  return kind === 'markdown' || kind === 'html'
}

export async function unzipNoteFiles(archive: Uint8Array, limit = maxArchiveBytes): Promise<Unzipped> {
  const { unzip } = await import('fflate')
  const skipped: SkippedFile[] = []
  let total = 0
  // Called once per entry, before it is inflated: an effect per entry is
  // the library's contract here.
  const filter = (file: UnzipFileInfo): boolean => {
    if (file.name.endsWith('/')) return false
    const kind = classifyImportFile(file.name, file.originalSize)
    if (kind === 'ignored') return false
    const tooLarge = kind === 'tooLarge' || total + file.originalSize > limit
    if (isNoteKind(kind) && !tooLarge) {
      total += file.originalSize
      return true
    }
    skipped.push({ path: file.name, reason: tooLarge ? 'tooLarge' : 'unsupported' })
    return false
  }
  const files = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(archive, { filter }, (error, data) => (error ? reject(error) : resolve(data)))
  })
  const entries = Object.entries(files).map(([path, bytes]) => ({
    path,
    kind: classifyImportFile(path, 0) as NoteFileKind,
    bytes,
  }))
  return { entries, skipped }
}
