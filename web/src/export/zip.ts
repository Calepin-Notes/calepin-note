import type { AsyncZippable } from 'fflate'
import { zipTimestamp } from '@/helpers/zip_timestamp'

/**
 * ZIP archives of exports. fflate is loaded on first use (dynamic import),
 * so it stays out of the main bundle.
 */
export interface ZipFile {
  /** Path inside the archive, folders joined by « / ». */
  path: string
  content: string
  /**
   * Modification time shown by archive tools (the note's `updated_at`),
   * clamped into the ZIP range; now when absent.
   */
  mtime?: string
}

/**
 * Builds the archive: one directory entry per folder (empty notebooks
 * included, dated now), one deflated UTF-8 file per entry. Every time goes
 * through `zipTimestamp`: a device clock out of the ZIP range never fails
 * the whole export.
 */
export async function zipFiles(
  files: readonly ZipFile[],
  folders: readonly string[] = []
): Promise<Uint8Array> {
  const { strToU8, zip } = await import('fflate')
  const now = new Date()
  const entries: AsyncZippable = Object.fromEntries([
    ...folders.map((folder) => [folder, [{}, { mtime: zipTimestamp(undefined, now) }]]),
    ...files.map((file) => [file.path, [strToU8(file.content), { mtime: zipTimestamp(file.mtime, now) }]]),
  ])
  return new Promise((resolve, reject) => {
    zip(entries, { level: 6 }, (error, data) => (error ? reject(error) : resolve(data)))
  })
}
