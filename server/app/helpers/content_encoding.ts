import { pipeline } from 'node:stream'
import { constants, createBrotliDecompress, createGunzip } from 'node:zlib'

/** Encodings of a response body the server reads. */
export type ReadableEncoding = 'identity' | 'gzip' | 'br'

const encodings = new Map<string, ReadableEncoding>([
  ['', 'identity'],
  ['identity', 'identity'],
  ['gzip', 'gzip'],
  ['x-gzip', 'gzip'],
  ['br', 'br'],
])

/**
 * Encoding announced by a `Content-Encoding` header, or `null` when it is
 * not read: an unknown one, or several stacked, each of which would
 * multiply what a few bytes can expand to.
 */
export function readableEncoding(contentEncoding: string | undefined): ReadableEncoding | null {
  return encodings.get((contentEncoding ?? '').trim().toLowerCase()) ?? null
}

/** The first `maxBytes` of a body; its source is dropped as soon as they are read. */
export async function* limitBytes(
  source: AsyncIterable<Uint8Array>,
  maxBytes: number
): AsyncGenerator<Uint8Array> {
  let left = maxBytes
  for await (const chunk of source) {
    yield chunk.subarray(0, left)
    left -= chunk.length
    if (left <= 0) {
      return
    }
  }
}

/**
 * Decompresses piece by piece, each one produced when the reader asks for
 * it. A body cut at the cap has no end: flushing gives what it holds
 * instead of an error.
 */
const decompressors = {
  gzip: () => createGunzip({ finishFlush: constants.Z_SYNC_FLUSH }),
  br: () => createBrotliDecompress({ finishFlush: constants.BROTLI_OPERATION_FLUSH }),
}

/**
 * First `maxBytes` of a body once decoded, from at most `maxBytes` received.
 * Both sides are capped: neither a small body that expands without end nor
 * an endless one that expands to nothing is read any further. Leaving the
 * iteration drops the source, and with it the connection.
 */
export function decodedBytes(
  source: NodeJS.ReadableStream & AsyncIterable<Uint8Array>,
  encoding: ReadableEncoding,
  maxBytes: number
): AsyncIterable<Uint8Array> {
  if (encoding === 'identity') {
    return limitBytes(source, maxBytes)
  }
  const decoded = pipeline(
    source,
    (received: AsyncIterable<Uint8Array>) => limitBytes(received, maxBytes),
    decompressors[encoding](),
    // A failure reaches the reader of `decoded`.
    () => {}
  )
  return limitBytes(decoded, maxBytes)
}
