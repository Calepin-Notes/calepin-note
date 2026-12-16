import { afterEach, expect, test, vi } from 'vitest'
import { ServerSentEventParser, TransportEventSource } from './transport_event_source'

/** A controllable `text/event-stream` answer: push chunks, then end it. */
function streamResponse(init: { status?: number; type?: string } = {}) {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({
    start(given) {
      controller = given
    },
  })
  const encoder = new TextEncoder()
  return {
    response: new Response(body, {
      status: init.status ?? 200,
      headers: { 'Content-Type': init.type ?? 'text/event-stream' },
    }),
    push: (text: string) => controller.enqueue(encoder.encode(text)),
    end: () => controller.close(),
  }
}

/** Lets the source's promise chain run. */
async function flush() {
  for (let round = 0; round < 10; round++) await Promise.resolve()
}

function record(source: TransportEventSource) {
  const events: string[] = []
  for (const type of ['open', 'error']) source.addEventListener(type, () => events.push(type))
  source.addEventListener('message', (event) => events.push(`message:${(event as MessageEvent<string>).data}`))
  return events
}

afterEach(() => {
  vi.useRealTimers()
})

test('parser: returns one message per blank-line terminated event', () => {
  const parser = new ServerSentEventParser()

  const events = parser.feed('data: {"a":1}\n\ndata: two\n\n')

  expect(events).toEqual([
    { type: 'message', data: '{"a":1}' },
    { type: 'message', data: 'two' },
  ])
})

test('parser: joins an event split across chunks and lines', () => {
  const parser = new ServerSentEventParser()

  const first = parser.feed('data: li')
  const second = parser.feed('ne 1\r')
  const third = parser.feed('\ndata: line 2\r\n\r\n')

  expect([...first, ...second]).toEqual([])
  expect(third).toEqual([{ type: 'message', data: 'line 1\nline 2' }])
})

test('parser: skips comments and events without data', () => {
  const parser = new ServerSentEventParser()

  const events = parser.feed(':ok\n\n: ping\n\nevent: custom\n\n')

  expect(events).toEqual([])
})

test('parser: keeps the event name and the retry delay', () => {
  const parser = new ServerSentEventParser()

  const events = parser.feed('retry: 1500\nevent: custom\ndata:x\n\n')

  expect(events).toEqual([{ type: 'custom', data: 'x' }])
  expect(parser.retryMs).toBe(1500)
})

test('parser: ignores a retry that is not a number', () => {
  const parser = new ServerSentEventParser()

  parser.feed('retry: soon\n\n')

  expect(parser.retryMs).toBeNull()
})

test('opens, then dispatches each message of the stream', async () => {
  const stream = streamResponse()
  const source = new TransportEventSource(() => Promise.resolve(stream.response))
  const events = record(source)

  await flush()
  stream.push(':ok\n\ndata: {"channel":"users/u1"}\n\n')
  await flush()

  expect(source.readyState).toBe(TransportEventSource.OPEN)
  expect(events).toEqual(['open', 'message:{"channel":"users/u1"}'])
  source.close()
})

test('reconnects after the stream ends', async () => {
  vi.useFakeTimers()
  const first = streamResponse()
  const second = streamResponse()
  const open = vi.fn().mockResolvedValueOnce(first.response).mockResolvedValueOnce(second.response)
  const source = new TransportEventSource(open, { retryMs: 1000 })
  const events = record(source)
  await flush()

  first.end()
  await flush()
  expect(source.readyState).toBe(TransportEventSource.CONNECTING)
  await vi.advanceTimersByTimeAsync(1000)

  expect(open).toHaveBeenCalledTimes(2)
  expect(events).toEqual(['open', 'error', 'open'])
  source.close()
})

test('retries when the server cannot be reached', async () => {
  vi.useFakeTimers()
  const stream = streamResponse()
  const open = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(stream.response)
  const source = new TransportEventSource(open, { retryMs: 500 })
  const events = record(source)
  await flush()

  await vi.advanceTimersByTimeAsync(500)

  expect(events).toEqual(['error', 'open'])
  source.close()
})

test('gives up without retrying when the server refuses the stream', async () => {
  vi.useFakeTimers()
  const open = vi.fn().mockResolvedValue(streamResponse({ status: 401, type: 'application/json' }).response)
  const source = new TransportEventSource(open, { retryMs: 500 })
  const events = record(source)
  await flush()

  await vi.advanceTimersByTimeAsync(5000)

  expect(events).toEqual(['error'])
  expect(source.readyState).toBe(TransportEventSource.CLOSED)
  expect(open).toHaveBeenCalledTimes(1)
})

test('stops retrying when a listener closes it on error', async () => {
  vi.useFakeTimers()
  const open = vi.fn().mockRejectedValue(new Error('offline'))
  const source = new TransportEventSource(open, { retryMs: 500 })
  source.addEventListener('error', () => source.close())
  await flush()

  await vi.advanceTimersByTimeAsync(5000)

  expect(open).toHaveBeenCalledTimes(1)
  expect(source.readyState).toBe(TransportEventSource.CLOSED)
})

test('close aborts the request', async () => {
  let signal: AbortSignal | undefined
  const source = new TransportEventSource((given) => {
    signal = given
    return new Promise(() => undefined)
  })
  await flush()

  source.close()

  expect(signal?.aborted).toBe(true)
  expect(source.readyState).toBe(TransportEventSource.CLOSED)
})

test('follows the retry delay sent by the server', async () => {
  vi.useFakeTimers()
  const first = streamResponse()
  const open = vi.fn().mockResolvedValueOnce(first.response).mockReturnValue(new Promise(() => undefined))
  const source = new TransportEventSource(open, { retryMs: 10_000 })
  await flush()

  first.push('retry: 200\n\n')
  await flush()
  first.end()
  await flush()
  await vi.advanceTimersByTimeAsync(200)

  expect(open).toHaveBeenCalledTimes(2)
  source.close()
})
