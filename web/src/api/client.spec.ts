import { afterEach, expect, test, vi } from 'vitest'
import { i18n } from '@/i18n'
import { apiRequest } from './client'
import { nativeFetch } from './native_fetch'

vi.mock('@/api/native_fetch', () => ({ nativeFetch: vi.fn() }))

afterEach(() => {
  i18n.global.locale.value = 'en'
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

test('asks the server for messages in the language shown, not the browser language', async () => {
  const fetchMock = vi.fn().mockImplementation(async () => new Response('{}', { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)

  await apiRequest('GET', '/api/auth/me')
  i18n.global.locale.value = 'fr'
  await apiRequest('GET', '/api/auth/me')

  const languages = fetchMock.mock.calls.map(([, init]) => new Headers(init.headers).get('Accept-Language'))
  expect(languages).toEqual(['en', 'fr'])
})

const tooMany = (headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ code: 'E_TOO_MANY_REQUESTS', message: 'x' }), { status: 429, headers })

test('a 429 carries the wait the server asks for', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(tooMany({ 'Retry-After': '42' })))

  await expect(apiRequest('GET', '/api/sync/pull')).rejects.toMatchObject({
    status: 429,
    code: 'E_TOO_MANY_REQUESTS',
    retryAfterMs: 42_000,
  })
})

test('desktop: a 429 of the native transport carries it too', async () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubEnv('VITE_SERVER_URL', 'https://notes.example.test')
  vi.mocked(nativeFetch).mockResolvedValue(tooMany({ 'retry-after': '42' }))

  await expect(apiRequest('GET', '/api/sync/pull')).rejects.toMatchObject({
    status: 429,
    retryAfterMs: 42_000,
  })
})

test('no wait without the header, nor on another status', async () => {
  const unavailable = new Response('{}', { status: 503, headers: { 'Retry-After': '42' } })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(tooMany()).mockResolvedValueOnce(unavailable))

  await expect(apiRequest('GET', '/api/sync/pull')).rejects.toMatchObject({ status: 429, retryAfterMs: null })
  await expect(apiRequest('GET', '/api/sync/pull')).rejects.toMatchObject({ status: 503, retryAfterMs: null })
})

/** A request that only ends when its signal aborts, as `fetch` does. */
function neverAnswers(_path: string, init: RequestInit = {}): Promise<Response> {
  return new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error))
  })
}

test('an aborted request fails as a network error', async () => {
  const fetchMock = vi.fn(neverAnswers)
  vi.stubGlobal('fetch', fetchMock)
  const controller = new AbortController()

  const request = apiRequest('POST', '/api/url-title', {}, {}, { signal: controller.signal })
  controller.abort()

  await expect(request).rejects.toMatchObject({ status: 0, code: 'E_NETWORK' })
  expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(controller.signal)
})

test('a request aborted while its answer arrives fails too', async () => {
  const controller = new AbortController()
  const body = new ReadableStream({
    start: (stream) => controller.signal.addEventListener('abort', () => stream.error(controller.signal.reason)),
  })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body)))

  const request = apiRequest('GET', '/api/sync/pull', undefined, {}, { signal: controller.signal })
  setTimeout(() => controller.abort())

  await expect(request).rejects.toMatchObject({ status: 0, code: 'E_NETWORK' })
})

test('desktop: the signal reaches the native transport', async () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubEnv('VITE_SERVER_URL', 'https://notes.example.test')
  vi.mocked(nativeFetch).mockImplementation(neverAnswers)
  const controller = new AbortController()

  const request = apiRequest('GET', '/api/sync/pull', undefined, {}, { signal: controller.signal })
  setTimeout(() => controller.abort())

  await expect(request).rejects.toMatchObject({ status: 0, code: 'E_NETWORK' })
})
