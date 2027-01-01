import { afterEach, expect, test, vi } from 'vitest'
import { connectRealtime, transportEventSource, transportHttpClient } from './realtime'
import { TransportEventSource } from './transport_event_source'

const httpFetch = vi.hoisted(() => vi.fn())
vi.mock('./transport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./transport')>()),
  httpFetch,
}))

const subscription = {
  onMessage: vi.fn(),
  create: vi.fn(() => Promise.resolve()),
  delete: vi.fn(() => Promise.resolve()),
}
const transmit = { subscription: vi.fn(() => subscription), close: vi.fn() }
let options: {
  beforeSubscribe: (request: Request) => void
  onSubscription: () => void
  eventSourceFactory?: unknown
  httpClientFactory?: unknown
} | null = null

vi.mock('@adonisjs/transmit-client', () => ({
  Transmit: vi.fn(function (this: unknown, given: typeof options) {
    options = given
    return transmit
  }),
}))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
})

test('subscribes to the user channel and forwards its messages', () => {
  vi.stubGlobal('EventSource', vi.fn())
  const onMessage = vi.fn()

  connectRealtime('u1', onMessage)

  expect(transmit.subscription).toHaveBeenCalledWith('users/u1')
  expect(subscription.onMessage).toHaveBeenCalledWith(onMessage)
  expect(subscription.create).toHaveBeenCalled()
})

test('sends the CSRF header with the subscription request', () => {
  vi.stubGlobal('EventSource', vi.fn())
  document.cookie = 'XSRF-TOKEN=abc'
  connectRealtime('u1', vi.fn())
  const request = new Request('http://localhost/__transmit/subscribe', { method: 'POST' })

  options?.beforeSubscribe(request)

  expect(request.headers.get('X-XSRF-TOKEN')).toBe('abc')
})

test('says when the channel comes back, not when it first opens', () => {
  vi.stubGlobal('EventSource', vi.fn())
  const onReconnected = vi.fn()
  connectRealtime('u1', vi.fn(), onReconnected)

  options?.onSubscription()
  expect(onReconnected).not.toHaveBeenCalled()

  options?.onSubscription()
  expect(onReconnected).toHaveBeenCalledTimes(1)
})

test('closes the stream and the subscription', () => {
  vi.stubGlobal('EventSource', vi.fn())

  connectRealtime('u1', vi.fn()).close()

  expect(subscription.delete).toHaveBeenCalled()
  expect(transmit.close).toHaveBeenCalled()
})

test('does nothing without EventSource', () => {
  vi.stubGlobal('EventSource', undefined)

  const connection = connectRealtime('u1', vi.fn())
  connection.close()

  expect(transmit.subscription).not.toHaveBeenCalled()
})

test('web: keeps the browser EventSource and HTTP client', () => {
  vi.stubGlobal('EventSource', vi.fn())

  connectRealtime('u1', vi.fn())

  expect(options?.eventSourceFactory).toBeUndefined()
  expect(options?.httpClientFactory).toBeUndefined()
})

test.each(['desktop', 'mobile'])(
  '%s: reads the stream and sends the subscriptions through the transport',
  (mode) => {
    vi.stubGlobal('EventSource', undefined)
    vi.stubEnv('MODE', mode)

    connectRealtime('u1', vi.fn())

    expect(transmit.subscription).toHaveBeenCalledWith('users/u1')
    expect(options?.eventSourceFactory).toBe(transportEventSource)
    expect(options?.httpClientFactory).toBe(transportHttpClient)
  }
)

test('transportEventSource opens the stream path through the transport', async () => {
  httpFetch.mockReturnValue(new Promise(() => undefined))

  const source = transportEventSource(new URL('https://notes.example.test/__transmit/events?uid=abc'))
  await Promise.resolve()

  expect(source).toBeInstanceOf(TransportEventSource)
  expect(httpFetch).toHaveBeenCalledWith(
    '/__transmit/events?uid=abc',
    expect.objectContaining({ headers: { Accept: 'text/event-stream' }, signal: expect.any(AbortSignal) })
  )
  source.close()
})

test('transportHttpClient sends the subscription POST through the transport', async () => {
  const response = new Response(null, { status: 204 })
  httpFetch.mockResolvedValue(response)
  const client = transportHttpClient('https://notes.example.test', 'uid-1')

  const request = client.createRequest('/__transmit/subscribe', { channel: 'users/u1' })
  const received = await client.send(request)

  expect(received).toBe(response)
  const [path, init] = httpFetch.mock.calls[0] as [string, RequestInit]
  expect(path).toBe('/__transmit/subscribe')
  expect(init.method).toBe('POST')
  expect(new Headers(init.headers).get('Content-Type')).toBe('application/json')
  expect(JSON.parse(init.body as string)).toEqual({ uid: 'uid-1', channel: 'users/u1' })
})
