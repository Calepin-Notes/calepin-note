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
  /** Size of the file in bytes, or null when this device does not know it. */
  sizeBytes: (id: string) => Promise<number | null>
}

/** Downloads running at once. */
const parallelDownloads = 6
/** Past this time, plus the one its size needs, a download means the server is unreachable. */
export const downloadTimeoutMs = 30_000
/** Slowest download waited for, in bytes per second: six at once then need about 1.5 Mbit/s. */
export const slowestDownloadRate = 32 * 1024

/** Time left to a download: a large image needs longer on a slow connection. */
export function downloadTimeoutFor(sizeBytes: number | null): number {
  return downloadTimeoutMs + Math.ceil(((sizeBytes ?? 0) / slowestDownloadRate) * 1000)
}

/** Downloads `ids`, a few at a time; the first one to time out ends them all. */
async function downloadAll(
  ids: readonly string[],
  source: Pick<AttachmentSource, 'download' | 'sizeBytes'>
): Promise<Map<string, Blob>> {
  const blobs = new Map<string, Blob>()
  const queue = [...ids]
  let stalled = false
  async function worker(): Promise<void> {
    for (let id = queue.shift(); id !== undefined && !stalled; id = queue.shift()) {
      try {
        const timeout = downloadTimeoutFor(await source.sizeBytes(id))
        const blob = await withTimeout(source.download(id), timeout)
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
    source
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
