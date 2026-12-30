import { afterEach, expect, test, vi } from 'vitest'
import { fetchUrlTitle } from './url_title'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.cookie = 'XSRF-TOKEN=; Max-Age=0'
})

function mockFetch(answer: Response | Error | Promise<Response>) {
  const fetchMock = vi.fn(() => (answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer)))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

test('asks the server for the title with the session and the CSRF header', async () => {
  document.cookie = 'XSRF-TOKEN=token-1'
  const fetchMock = mockFetch(json({ title: 'Example Domain' }))

  expect(await fetchUrlTitle('https://example.test/a')).toBe('Example Domain')

  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [path, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
  expect(path).toBe('/api/url-title')
  expect(init.method).toBe('POST')
  expect(init.credentials).toBe('same-origin')
  expect(init.body).toBe(JSON.stringify({ url: 'https://example.test/a' }))
  expect(init.headers).toMatchObject({ 'X-XSRF-TOKEN': 'token-1', 'Content-Type': 'application/json' })
})

test('answers null when the page has no title or the answer is malformed', async () => {
  mockFetch(json({ title: null }))
  expect(await fetchUrlTitle('https://example.test')).toBeNull()

  mockFetch(json({ title: 42 }))
  expect(await fetchUrlTitle('https://example.test')).toBeNull()

  mockFetch(new Response('not json'))
  expect(await fetchUrlTitle('https://example.test')).toBeNull()
})

test.each([401, 403, 422, 429, 500])('answers null on a %i instead of throwing', async (status) => {
  mockFetch(json({ code: 'E_ANY', message: 'no' }, status))

  expect(await fetchUrlTitle('https://example.test')).toBeNull()
})

test('answers null when the network fails', async () => {
  mockFetch(new TypeError('Failed to fetch'))

  expect(await fetchUrlTitle('https://example.test')).toBeNull()
})

test('sends nothing while offline', async () => {
  const fetchMock = mockFetch(json({ title: 'never' }))
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)

  expect(await fetchUrlTitle('https://example.test')).toBeNull()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('gives up after the timeout and stops the request', async () => {
  let signal: AbortSignal | null | undefined
  const fetchMock = vi.fn((_path: string, init: RequestInit) => {
    signal = init.signal
    return new Promise<Response>((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(signal?.reason as Error))
    })
  })
  vi.stubGlobal('fetch', fetchMock)

  expect(await fetchUrlTitle('https://example.test', { timeoutMs: 20 })).toBeNull()

  expect(signal?.aborted).toBe(true)
})

test('never sends an address with a query string', async () => {
  const fetchMock = mockFetch(json({ title: 'Signed in' }))

  expect(await fetchUrlTitle('https://example.test/sign-in?token=abc')).toBeNull()

  expect(fetchMock).not.toHaveBeenCalled()
})
