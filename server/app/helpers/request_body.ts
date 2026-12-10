import type { Readable } from 'node:stream'

/**
 * Reads a stream into a buffer. Returns null as soon as it holds more than
 * `maxBytes`: the stream is paused and detached at once, never drained or
 * buffered, so that an oversized upload cannot fill the memory or keep the
 * handler waiting. A stream that closes before its end (client gone) rejects
 * instead of hanging. The connection is left open so that the answer reaches
 * the client (destroying the request would swallow it).
 */
export function readLimited(stream: Readable, maxBytes: number): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    const detach = () => {
      stream.off('data', onData)
      stream.off('end', onEnd)
      stream.off('error', reject)
      stream.off('close', onClose)
    }
    const onData = (chunk: Buffer | string) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      total += buffer.length
      if (total <= maxBytes) {
        chunks.push(buffer)
        return
      }
      chunks.length = 0
      detach()
      stream.pause()
      resolve(null)
    }
    const onEnd = () => {
      detach()
      resolve(Buffer.concat(chunks, total))
    }
    // `close` without `end`: the client went away or the stream was destroyed.
    const onClose = () => {
      detach()
      reject(new Error('Request aborted'))
    }
    stream.on('data', onData)
    stream.on('end', onEnd)
    stream.on('error', reject)
    stream.on('close', onClose)
  })
}

/**
 * `Content-Length` as a number: null when the header is absent, NaN when it
 * is not a plain non-negative integer (callers refuse it).
 */
export function parseContentLength(header: string | undefined): number | null {
  if (header === undefined || header.trim() === '') return null
  return /^\d+$/.test(header.trim()) ? Number(header.trim()) : Number.NaN
}

/**
 * Media type of a `Content-Type` header (parameters dropped, lower case),
 * or null when absent.
 */
export function mediaType(header: string | undefined): string | null {
  const value = header?.split(';')[0]?.trim().toLowerCase()
  return value ? value : null
}
