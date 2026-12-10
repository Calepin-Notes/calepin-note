import type { Readable } from 'node:stream'

/**
 * Reads a stream into a buffer. Returns null when it holds more than
 * `maxBytes`: the excess is drained but never buffered, so that an oversized
 * upload cannot fill the memory and the connection stays usable for the
 * answer (destroying the request would swallow it).
 */
export function readLimited(stream: Readable, maxBytes: number): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    let exceeded = false
    stream.on('data', (chunk: Buffer | string) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      total += buffer.length
      if (total > maxBytes) {
        exceeded = true
        chunks.length = 0
        return
      }
      if (!exceeded) chunks.push(buffer)
    })
    stream.on('end', () => resolve(exceeded ? null : Buffer.concat(chunks, total)))
    stream.on('error', reject)
    stream.on('aborted', () => reject(new Error('Request aborted')))
  })
}

/**
 * Media type of a `Content-Type` header (parameters dropped, lower case),
 * or null when absent.
 */
export function mediaType(header: string | undefined): string | null {
  const value = header?.split(';')[0]?.trim().toLowerCase()
  return value ? value : null
}
