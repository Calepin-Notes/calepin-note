import { afterEach, describe, expect, test, vi } from 'vitest'
import { encodeMessage, nativeFetch, nativeProviderFetch, type BodyMessage } from './native_fetch'

/** The Tauri IPC: `invoke` and channels, faked. */
const tauri = vi.hoisted(() => {
  class FakeChannel {
    static last: FakeChannel | null = null
    static next = 1
    id = FakeChannel.next++
    onmessage: (message: unknown) => void = () => undefined
    constructor() {
      FakeChannel.last = this
    }
    toJSON() {
      return `__CHANNEL__:${this.id}`
    }
  }
  return { invoke: vi.fn(), FakeChannel }
})
vi.mock('@tauri-apps/api/core', () => ({ invoke: tauri.invoke, Channel: tauri.FakeChannel }))

interface SentHead {
  method: string
  path?: string
  url?: string
  headers: [string, string][]
  channel: string
}

interface Head {
  status: number
  statusText?: string
  headers?: [string, string][]
}

/** The native side answers `head`, then sends `messages` on the body channel. */
function answer(head: Head, messages: BodyMessage[] = [{ end: true }], fetchCommand = 'api_fetch') {
  tauri.invoke.mockImplementation((command: string) => {
    if (command !== fetchCommand) return Promise.resolve()
    queueMicrotask(() => messages.forEach((message) => channel().onmessage(message)))
    return Promise.resolve({ statusText: '', headers: [], ...head })
  })
}

function channel() {
  const last = tauri.FakeChannel.last
  if (!last) throw new Error('no channel')
  return last
}

function bytes(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer
}

/** Reads a framed message back (the native side's decoding). */
function decode(message: Uint8Array): { head: SentHead; body: string } {
  const view = new DataView(message.buffer, message.byteOffset, message.byteLength)
  const length = view.getUint32(0)
  const head = JSON.parse(new TextDecoder().decode(message.subarray(4, 4 + length))) as SentHead
  // Header names in lower case, as HTTP compares them.
  const headers = head.headers.map(([name, value]): [string, string] => [name.toLowerCase(), value])
  return { head: { ...head, headers }, body: new TextDecoder().decode(message.subarray(4 + length)) }
}

/** The request the `api_fetch` command (or `fetchCommand`) received. */
function sent(fetchCommand = 'api_fetch') {
  const call = tauri.invoke.mock.calls.find(([command]) => command === fetchCommand)
  return decode(call?.[1] as Uint8Array)
}

/** The streamed body of an answer (always there for a 200). */
function bodyOf(response: Response): ReadableStream<Uint8Array> {
  if (!response.body) throw new Error('no body')
  return response.body
}

function cancelCalls() {
  return tauri.invoke.mock.calls.filter(([command]) => command === 'api_fetch_cancel')
}

afterEach(() => {
  vi.clearAllMocks()
})

test('frames a head and a body', () => {
  const message = encodeMessage(
    { method: 'GET', path: '/', headers: [], channel: 'c' },
    new Uint8Array([65, 66])
  )

  expect(decode(message)).toEqual({
    head: { method: 'GET', path: '/', headers: [], channel: 'c' },
    body: 'AB',
  })
})

test('sends the method, the path, the headers and the body channel through the app command', async () => {
  answer({ status: 200 })

  await nativeFetch('/api/sync/pull', { headers: { Accept: 'application/json' } })

  expect(tauri.invoke).toHaveBeenCalledWith('api_fetch', expect.any(Uint8Array))
  expect(sent().head).toEqual({
    method: 'GET',
    path: '/api/sync/pull',
    headers: [['accept', 'application/json']],
    channel: channel().toJSON(),
  })
  expect(sent().body).toBe('')
})

test('sends a JSON body with the content type given', async () => {
  answer({ status: 200 })

  await nativeFetch('/api/sync/push', {
    method: 'post',
    headers: { 'Content-Type': 'application/json' },
    body: '{"a":1}',
  })

  expect(sent().head.method).toBe('POST')
  expect(sent().head.headers).toContainEqual(['content-type', 'application/json'])
  expect(sent().body).toBe('{"a":1}')
})

test('sends a file as is, with its type', async () => {
  answer({ status: 200 })

  await nativeFetch('/api/attachments/a', {
    method: 'PUT',
    body: new Blob(['png bytes'], { type: 'image/png' }),
  })

  expect(sent().head.headers).toContainEqual(['content-type', 'image/png'])
  expect(sent().body).toBe('png bytes')
})

test('gives the answer its status, headers and body, from the chunks of the channel', async () => {
  answer({ status: 403, statusText: 'Forbidden', headers: [['content-type', 'application/json']] }, [
    bytes('{"code":'),
    bytes('"E_BAD_CSRF_TOKEN"}'),
    { end: true },
  ])

  const response = await nativeFetch('/api/sync/push', { method: 'POST' })

  expect(response.status).toBe(403)
  expect(response.ok).toBe(false)
  expect(response.headers.get('content-type')).toBe('application/json')
  expect(await response.json()).toEqual({ code: 'E_BAD_CSRF_TOKEN' })
})

test('keeps the binary bytes of a file', async () => {
  answer({ status: 200 }, [new Uint8Array([0, 1, 255]).buffer, { end: true }])

  const response = await nativeFetch('/api/attachments/a')

  expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([0, 1, 255])
})

test('keeps the CSRF cookie the native side forwards', async () => {
  answer({ status: 200, headers: [['set-cookie', 'XSRF-TOKEN=t; Path=/']] })

  const response = await nativeFetch('/api/auth/me')

  expect(response.headers.get('set-cookie')).toBe('XSRF-TOKEN=t; Path=/')
})

test('answers without a body when the status has none', async () => {
  answer({ status: 204 })

  const response = await nativeFetch('/api/auth/logout', { method: 'POST' })

  expect(response.status).toBe(204)
  expect(response.body).toBeNull()
})

test('streams a long-lived body as its chunks arrive', async () => {
  answer({ status: 200, headers: [['content-type', 'text/event-stream']] }, [bytes('data: 1\n\n')])

  const response = await nativeFetch('/__transmit/events')
  const reader = bodyOf(response).getReader()
  const first = await reader.read()
  channel().onmessage(bytes('data: 2\n\n'))
  const second = await reader.read()

  expect(new TextDecoder().decode(first.value)).toBe('data: 1\n\n')
  expect(new TextDecoder().decode(second.value)).toBe('data: 2\n\n')
})

test('stops the native request when the body is cancelled', async () => {
  answer({ status: 200 }, [bytes('data: 1\n\n')])
  const response = await nativeFetch('/__transmit/events')

  await bodyOf(response).cancel()

  expect(cancelCalls()).toEqual([['api_fetch_cancel', { channel: channel().id }]])
})

test('stops the native request and errors the body when the signal aborts', async () => {
  answer({ status: 200 }, [bytes('data: 1\n\n')])
  const controller = new AbortController()
  const response = await nativeFetch('/__transmit/events', { signal: controller.signal })
  const reader = bodyOf(response).getReader()
  await reader.read()

  controller.abort()

  await expect(reader.read()).rejects.toMatchObject({ name: 'AbortError' })
  expect(cancelCalls()).toHaveLength(1)
})

test('rejects at once when the signal aborts before the server answered', async () => {
  tauri.invoke.mockImplementation((command: string) =>
    command === 'api_fetch' ? new Promise(() => undefined) : Promise.resolve()
  )
  const controller = new AbortController()
  const pending = nativeFetch('/api/sync/pull', { signal: controller.signal })
  await vi.waitFor(() => expect(tauri.invoke).toHaveBeenCalledWith('api_fetch', expect.anything()))

  controller.abort()

  await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  expect(cancelCalls()).toHaveLength(1)
})

test('sends nothing when the signal already aborted', async () => {
  const controller = new AbortController()
  controller.abort()

  await expect(nativeFetch('/api/sync/pull', { signal: controller.signal })).rejects.toMatchObject({
    name: 'AbortError',
  })
  expect(tauri.invoke).not.toHaveBeenCalled()
})

test('errors the body when the connection breaks off', async () => {
  answer({ status: 200 }, [bytes('{"a"'), { error: 'connection reset' }])

  const response = await nativeFetch('/api/sync/pull')

  await expect(response.text()).rejects.toThrow('connection reset')
})

test('rejects when the native side fails, as a network error', async () => {
  tauri.invoke.mockRejectedValue('error sending request')

  await expect(nativeFetch('/api/auth/me')).rejects.toBe('error sending request')
})

test('carries the real-time stream of a TransportEventSource and stops it natively on close', async () => {
  const { TransportEventSource } = await import('./transport_event_source')
  answer({ status: 200, headers: [['content-type', 'text/event-stream']] }, [bytes('data: {"n":1}\n\n')])
  const received: string[] = []
  const source = new TransportEventSource((signal) =>
    nativeFetch('/__transmit/events?uid=u', { headers: { Accept: 'text/event-stream' }, signal })
  )
  source.addEventListener('message', (event) => received.push((event as MessageEvent<string>).data))
  await vi.waitFor(() => expect(received).toEqual(['{"n":1}']))
  channel().onmessage(bytes('data: {"n":2}\n\n'))
  await vi.waitFor(() => expect(received).toEqual(['{"n":1}', '{"n":2}']))

  source.close()

  expect(sent().head.path).toBe('/__transmit/events?uid=u')
  await vi.waitFor(() => expect(cancelCalls()).toEqual([['api_fetch_cancel', { channel: channel().id }]]))
})

describe('nativeProviderFetch', () => {
  test('sends the full URL of the AI provider through the assistant command, with the key header and the body', async () => {
    answer({ status: 200 }, [bytes('data: hi\n\n'), { end: true }], 'assistant_fetch')

    const response = await nativeProviderFetch('https://api.openai.com/v1/chat/completions', {
      method: 'post',
      headers: { authorization: 'Bearer sk-test', 'content-type': 'application/json' },
      body: '{"stream":true}',
    })

    expect(tauri.invoke).not.toHaveBeenCalledWith('api_fetch', expect.anything())
    expect(sent('assistant_fetch')).toEqual({
      head: {
        method: 'POST',
        url: 'https://api.openai.com/v1/chat/completions',
        headers: [
          ['authorization', 'Bearer sk-test'],
          ['content-type', 'application/json'],
        ],
        channel: channel().toJSON(),
      },
      body: '{"stream":true}',
    })
    expect(await response.text()).toBe('data: hi\n\n')
  })

  test('accepts a URL object', async () => {
    answer({ status: 200 }, [{ end: true }], 'assistant_fetch')

    await nativeProviderFetch(new URL('http://localhost:11434/v1/models'))

    expect(sent('assistant_fetch').head).toMatchObject({
      method: 'GET',
      url: 'http://localhost:11434/v1/models',
    })
  })

  test('reads a Request for its URL, method, headers and body', async () => {
    answer({ status: 200 }, [{ end: true }], 'assistant_fetch')

    await nativeProviderFetch(
      new Request('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': 'k' },
        body: 'hello',
      })
    )

    const { head, body } = sent('assistant_fetch')
    expect(head.url).toBe('https://api.anthropic.com/v1/messages')
    expect(head.method).toBe('POST')
    expect(head.headers).toContainEqual(['x-api-key', 'k'])
    expect(body).toBe('hello')
  })

  test('stops the native call when the signal aborts while the reply streams in', async () => {
    answer({ status: 200 }, [bytes('data: 1\n\n')], 'assistant_fetch')
    const controller = new AbortController()

    const response = await nativeProviderFetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
    })
    controller.abort()

    await expect(response.text()).rejects.toThrow()
    expect(cancelCalls()).toEqual([['api_fetch_cancel', { channel: channel().id }]])
  })
})
