/** One event of a `text/event-stream` (the fields this app uses). */
export interface ServerSentEvent {
  type: string
  data: string
}

/**
 * Incremental parser of a `text/event-stream` body (WHATWG HTML, "Server-sent
 * events", event stream interpretation). Fed with decoded text in chunks of
 * any size: a line or an event may be split across chunks. Comments (`:ok`,
 * the server's pings) are skipped; `retry:` is reported through `retryMs`.
 */
export class ServerSentEventParser {
  #buffer = ''
  #data: string[] = []
  #type = ''
  /** Reconnection delay asked by the server, if any. */
  retryMs: number | null = null

  feed(chunk: string): ServerSentEvent[] {
    this.#buffer += chunk
    const events: ServerSentEvent[] = []
    let start = 0
    for (let index = 0; index < this.#buffer.length; index++) {
      const char = this.#buffer[index]
      if (char !== '\n' && char !== '\r') continue
      // A CR at the very end may be the first half of a CRLF: wait for more.
      if (char === '\r' && index === this.#buffer.length - 1) break
      const event = this.#line(this.#buffer.slice(start, index))
      if (event) events.push(event)
      if (char === '\r' && this.#buffer[index + 1] === '\n') index++
      start = index + 1
    }
    this.#buffer = this.#buffer.slice(start)
    return events
  }

  #line(line: string): ServerSentEvent | null {
    if (line === '') return this.#dispatch()
    if (line.startsWith(':')) return null
    const colon = line.indexOf(':')
    const field = colon === -1 ? line : line.slice(0, colon)
    let value = colon === -1 ? '' : line.slice(colon + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    if (field === 'data') this.#data.push(value)
    else if (field === 'event') this.#type = value
    else if (field === 'retry' && /^\d+$/.test(value)) this.retryMs = Number(value)
    return null
  }

  #dispatch(): ServerSentEvent | null {
    const event = this.#data.length > 0 ? { type: this.#type || 'message', data: this.#data.join('\n') } : null
    this.#data = []
    this.#type = ''
    return event
  }
}

/** Opens the stream: one GET, aborted through `signal` when the source closes. */
export type OpenStream = (signal: AbortSignal) => Promise<Response>

/** Delay before reconnecting after a dropped stream (the spec leaves it to the client). */
export const DEFAULT_RETRY_MS = 3000

/**
 * An `EventSource` look-alike whose stream is read through any `fetch`
 * (the desktop transport): the browser's `EventSource` cannot leave through
 * the app's native `api_fetch` command. It keeps the behaviour `@adonisjs/transmit-client`
 * relies on: `open` once the stream answers, `message` per event, `error`
 * then a new attempt after `retryMs` when the stream drops or cannot be
 * reached, and `error` without retry when the server refuses it (not a 200
 * `text/event-stream`, as a native `EventSource` does).
 */
export class TransportEventSource extends EventTarget {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSED = 2

  readyState: 0 | 1 | 2 = TransportEventSource.CONNECTING
  readonly withCredentials = true

  readonly #open: OpenStream
  #retryMs: number
  #controller: AbortController | null = null
  #timer: ReturnType<typeof setTimeout> | null = null

  constructor(open: OpenStream, options: { retryMs?: number } = {}) {
    super()
    this.#open = open
    this.#retryMs = options.retryMs ?? DEFAULT_RETRY_MS
    void this.#connect()
  }

  close(): void {
    this.readyState = TransportEventSource.CLOSED
    if (this.#timer !== null) clearTimeout(this.#timer)
    this.#timer = null
    this.#controller?.abort()
    this.#controller = null
  }

  get #closed(): boolean {
    return this.readyState === TransportEventSource.CLOSED
  }

  async #connect(): Promise<void> {
    const controller = new AbortController()
    this.#controller = controller
    let response: Response
    try {
      response = await this.#open(controller.signal)
    } catch {
      if (!this.#closed) this.#retry()
      return
    }
    if (this.#closed) {
      void response.body?.cancel().catch(() => undefined)
      return
    }
    const type = response.headers.get('Content-Type') ?? ''
    if (response.status !== 200 || !type.startsWith('text/event-stream') || response.body === null) {
      void response.body?.cancel().catch(() => undefined)
      this.readyState = TransportEventSource.CLOSED
      this.dispatchEvent(new Event('error'))
      return
    }
    this.readyState = TransportEventSource.OPEN
    this.dispatchEvent(new Event('open'))
    await this.#read(response.body).catch(() => undefined)
    if (!this.#closed) this.#retry()
  }

  async #read(body: ReadableStream<Uint8Array>): Promise<void> {
    const reader = body.getReader()
    const decoder = new TextDecoder()
    const parser = new ServerSentEventParser()
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done || this.#closed) return
        for (const event of parser.feed(decoder.decode(value, { stream: true }))) {
          if (this.#closed) return
          this.dispatchEvent(new MessageEvent(event.type, { data: event.data }))
        }
        if (parser.retryMs !== null) this.#retryMs = parser.retryMs
      }
    } finally {
      void reader.cancel().catch(() => undefined)
    }
  }

  /** The stream dropped or could not be reached: report it, then try again. */
  #retry(): void {
    this.#controller = null
    this.readyState = TransportEventSource.CONNECTING
    this.dispatchEvent(new Event('error'))
    // A listener may have closed the source (Transmit gives up after a few attempts).
    if (this.#closed) return
    this.#timer = setTimeout(() => {
      this.#timer = null
      void this.#connect()
    }, this.#retryMs)
  }
}
