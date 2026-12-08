import type { AsyncZippable } from 'fflate'

/**
 * ZIP archives of exports. fflate is loaded on first use (dynamic import),
 * so it stays out of the main bundle.
 */
export interface ZipFile {
  /** Path inside the archive, folders joined by « / ». */
  path: string
  content: string
  /** Modification time shown by archive tools (the note's `updated_at`). */
  mtime?: string
}

/**
 * Builds the archive: one directory entry per folder (empty notebooks
 * included), one deflated UTF-8 file per entry.
 */
export async function zipFiles(
  files: readonly ZipFile[],
  folders: readonly string[] = []
): Promise<Uint8Array> {
  const { strToU8, zip } = await import('fflate')
  const entries: AsyncZippable = Object.fromEntries([
    ...folders.map((folder) => [folder, {}]),
    ...files.map((file) => [file.path, [strToU8(file.content), file.mtime ? { mtime: file.mtime } : {}]]),
  ])
  return new Promise((resolve, reject) => {
    zip(entries, { level: 6 }, (error, data) => (error ? reject(error) : resolve(data)))
  })
}
