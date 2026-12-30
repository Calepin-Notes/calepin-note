import type { AsyncZippable } from 'fflate'
import { zipTimestamp } from '@calepin/shared'

/**
 * ZIP archives of exports. fflate is loaded on first use (dynamic import),
 * so it stays out of the main bundle.
 */
export interface ZipFile {
  /** Path inside the archive, folders joined by « / ». */
  path: string
  /** Text (stored in UTF-8), or the bytes of an image. */
  content: string | Uint8Array
  /**
   * Modification time shown by archive tools (the note's `updated_at`),
   * clamped into the ZIP range; now when absent.
   */
  mtime?: string
}

/** Loads fflate; ahead of time, it lets an archive be built later without the network. */
export const loadZip = () => import('fflate')

/**
 * Builds the archive: one directory entry per folder (empty notebooks
 * included, dated now), one file per entry; texts are deflated, images,
 * already compressed, are stored as they are. Every time goes
 * through `zipTimestamp`: a device clock out of the ZIP range never fails
 * the whole export.
 */
export async function zipFiles(
  files: readonly ZipFile[],
  folders: readonly string[] = []
): Promise<Uint8Array> {
  const { strToU8, zip } = await loadZip()
  const now = new Date()
  const entries: AsyncZippable = Object.fromEntries([
    ...folders.map((folder) => [folder, [{}, { mtime: zipTimestamp(undefined, now) }]]),
    ...files.map(({ path, content, mtime }) => [
      path,
      typeof content === 'string'
        ? [strToU8(content), { mtime: zipTimestamp(mtime, now) }]
        : [content, { mtime: zipTimestamp(mtime, now), level: 0 }],
    ]),
  ])
  return new Promise((resolve, reject) => {
    zip(entries, { level: 6 }, (error, data) => (error ? reject(error) : resolve(data)))
  })
}
