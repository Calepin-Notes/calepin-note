/**
 * Desktop only: a request to the server through the app's `api_fetch`
 * command (desktop/src-tauri/src/server_api.rs). The native side adds the
 * server's origin and its cookies: the session cookie never reaches the
 * webview (issue #113).
 *
 * The request is one binary message: a 4-byte big-endian length, a JSON
 * head, then the body as is (a file travels without JSON or base64). The
 * command answers the head of the response; its body arrives on a channel,
 * chunk by chunk as it comes (a long-lived event stream included).
 * Aborting the request, or cancelling its body, stops it on the native side
 * (`api_fetch_cancel`).
 */
import type { Channel } from '@tauri-apps/api/core'

/** Head of a request, as the native side reads it. */
interface RequestHead {
  method: string
  path: string
  headers: [string, string][]
  /** The channel the body of the answer comes back on. */
  channel: string
}

/** Head of an answer, as the command returns it. */
interface ResponseHead {
  status: number
  statusText: string
  headers: [string, string][]
}

/** A message of the body channel: a chunk, its end, or a failure. */
export type BodyMessage = ArrayBuffer | { end: true } | { error: string }

/** Statuses whose `Response` must have no body. */
const NULL_BODY_STATUSES = new Set([101, 103, 204, 205, 304])

/** A head and a body in one message. */
export function encodeMessage(head: unknown, body: Uint8Array): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify(head))
  const message = new Uint8Array(4 + json.length + body.length)
  new DataView(message.buffer).setUint32(0, json.length)
  message.set(json, 4)
  message.set(body, 4 + json.length)
  return message
}

/**
 * The body as bytes and the content type a browser `fetch` would give it
 * (a string is text, a Blob has its type).
 */
async function bodyOf(body: BodyInit | null | undefined): Promise<{ bytes: Uint8Array; type: string | null }> {
  if (body === null || body === undefined) return { bytes: new Uint8Array(), type: null }
  const wrapped = new Response(body)
  return { bytes: new Uint8Array(await wrapped.arrayBuffer()), type: wrapped.headers.get('Content-Type') }
}

/** The body of the answer, fed by `channel`; `stop` ends it with an error. */
export interface ChannelBody {
  stream: ReadableStream<Uint8Array>
  stop(reason: unknown): void
}

/**
 * A stream of the chunks `channel` delivers, closed by its end message.
 * Cancelling it (the reader gave up) calls `cancel` once, so the native
 * side stops reading the server.
 */
export function channelBody(channel: Channel<BodyMessage>, cancel: () => void): ChannelBody {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  let done = false
  const finish = (end: () => void) => {
    if (done) return
    done = true
    end()
  }
  const stream = new ReadableStream<Uint8Array>({
    start: (started) => {
      controller = started
    },
    cancel: () => finish(cancel),
  })
  channel.onmessage = (message) => {
    if (message instanceof ArrayBuffer) {
      if (!done) controller.enqueue(new Uint8Array(message))
      return
    }
    finish(() => ('error' in message ? controller.error(new TypeError(message.error)) : controller.close()))
  }
  const stop = (reason: unknown) =>
    finish(() => {
      cancel()
      controller.error(reason)
    })
  return { stream, stop }
}

/** The error `fetch` rejects with once its signal aborted. */
function abortError(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException('The operation was aborted.', 'AbortError')
}

/** `pending`, or a rejection as soon as `signal` aborts. */
function untilAborted<T>(pending: Promise<T>, signal: AbortSignal | null | undefined): Promise<T> {
  if (!signal) return pending
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(abortError(signal))
    signal.addEventListener('abort', abort, { once: true })
    pending.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}

/** The `Response` of a head and its streamed body. */
function responseOf(head: ResponseHead, body: ChannelBody): Response {
  const empty = NULL_BODY_STATUSES.has(head.status)
  if (empty) void body.stream.cancel()
  const response = new Response(empty ? null : body.stream, { status: head.status, statusText: head.statusText })
  // A `Response` drops `Set-Cookie`; plain `Headers` keep it. The native
  // side only forwards the CSRF cookie, which the transport reads.
  Object.defineProperty(response, 'headers', { value: new Headers(head.headers) })
  return response
}

/**
 * Sends `path` (on the app's server) with `init`, as `fetch` would: the
 * promise resolves with the head, the body streams in. A failure of the
 * native side (server unreachable, path refused) rejects, as a network
 * error does; an aborted `init.signal` rejects with its reason and stops
 * the request, or the body still coming.
 */
export async function nativeFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const signal = init.signal
  const headers = new Headers(init.headers)
  const { bytes, type } = await bodyOf(init.body)
  if (type !== null && !headers.has('Content-Type')) headers.set('Content-Type', type)

  const { Channel, invoke } = await import('@tauri-apps/api/core')
  if (signal?.aborted) throw abortError(signal)
  const channel = new Channel<BodyMessage>()
  const cancel = () => void invoke('api_fetch_cancel', { channel: channel.id }).catch(() => undefined)
  const body = channelBody(channel, cancel)
  signal?.addEventListener('abort', () => body.stop(abortError(signal)), { once: true })

  const method = (init.method ?? 'GET').toUpperCase()
  const head: RequestHead = { method, path, headers: [...headers], channel: channel.toJSON() }
  const answer = invoke<ResponseHead>('api_fetch', encodeMessage(head, bytes))
  return responseOf(await untilAborted(answer, signal), body)
}
