import { afterEach, expect, test, vi } from 'vitest'
import { connectRealtime } from './realtime'

const subscription = {
  onMessage: vi.fn(),
  create: vi.fn(() => Promise.resolve()),
  delete: vi.fn(() => Promise.resolve()),
}
const transmit = { subscription: vi.fn(() => subscription), close: vi.fn() }
let options: { beforeSubscribe: (request: Request) => void } | null = null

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

test('opens no stream in the desktop app', () => {
  vi.stubGlobal('EventSource', vi.fn())
  vi.stubEnv('MODE', 'desktop')

  const connection = connectRealtime('u1', vi.fn())
  connection.close()

  expect(transmit.subscription).not.toHaveBeenCalled()
})
