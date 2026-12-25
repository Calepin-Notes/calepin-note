import { TimeoutError, withTimeout } from '@/helpers/timeout'

/** File of an attachment, ready to go into an archive. */
export interface ArchivedAttachment {
  filename: string
  bytes: Uint8Array
}

export interface AttachmentSource {
  /** File kept on this device, or null; never goes to the network. */
  stored: (id: string) => Promise<Blob | null>
  /** File from the server, or null when it is out of reach. */
  download: (id: string) => Promise<Blob | null>
  /** Name of the file, or null when this device does not know it. */
  filename: (id: string) => Promise<string | null>
}

/** Downloads running at once. */
const parallelDownloads = 6
/** Past this time the server is taken as unreachable. */
export const downloadTimeoutMs = 30_000

/** Downloads `ids`, a few at a time; the first one to time out ends them all. */
async function downloadAll(
  ids: readonly string[],
  download: AttachmentSource['download']
): Promise<Map<string, Blob>> {
  const blobs = new Map<string, Blob>()
  const queue = [...ids]
  let stalled = false
  async function worker(): Promise<void> {
    for (let id = queue.shift(); id !== undefined && !stalled; id = queue.shift()) {
      try {
        const blob = await withTimeout(download(id), downloadTimeoutMs)
        if (blob) blobs.set(id, blob)
      } catch (error) {
        // Any other failure only concerns this image.
        if (error instanceof TimeoutError) stalled = true
      }
    }
  }
  await Promise.all(Array.from({ length: parallelDownloads }, worker))
  return blobs
}

/**
 * Files of the attachments of an export (issue #70), by id: every one kept
 * on this device, then the others from the server. The export is a safety
 * net: an image out of reach is left out of the answer, never an error, and
 * a server that no longer answers cannot hold the archive back for long.
 */
export async function collectAttachments(
  ids: readonly string[],
  source: AttachmentSource
): Promise<Map<string, ArchivedAttachment>> {
  const stored = new Map(await Promise.all(ids.map(async (id) => [id, await source.stored(id)] as const)))
  const downloaded = await downloadAll(
    ids.filter((id) => !stored.get(id)),
    source.download
  )
  const files = await Promise.all(
    ids.map(async (id) => {
      const blob = stored.get(id) ?? downloaded.get(id)
      if (!blob) return []
      const filename = (await source.filename(id)) ?? `image.${blob.type.split('/')[1] || 'webp'}`
      const file = { filename, bytes: new Uint8Array(await blob.arrayBuffer()) }
      return [[id, file] as const]
    })
  )
  return new Map(files.flat())
}
