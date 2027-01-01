import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { csrfHeaders, httpFetch, resetDesktopCsrf } from './transport'

const nativeFetch = vi.hoisted(() => vi.fn())
vi.mock('@/api/native_fetch', () => ({ nativeFetch }))

const SERVER = 'https://notes.example.test'

/**
 * An answer of the native client: unlike a browser `Response`, it exposes
 * the `Set-Cookie` headers of the server.
 */
function answer(setCookies: string[] = [], status = 200): Response {
  const response = new Response(status === 204 ? null : '{}', { status })
  vi.spyOn(response.headers, 'getSetCookie').mockReturnValue(setCookies)
  return response
}

function desktop() {
  vi.stubEnv('MODE', 'desktop')
  vi.stubEnv('VITE_SERVER_URL', SERVER)
}

beforeEach(() => {
  resetDesktopCsrf()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
})

test('web: sends a same-origin request with the session cookie', async () => {
  const response = answer()
  const fetchMock = vi.fn().mockResolvedValue(response)
  vi.stubGlobal('fetch', fetchMock)

  const received = await httpFetch('/api/auth/me', { method: 'GET' })

  expect(received).toBe(response)
  expect(fetchMock).toHaveBeenCalledWith('/api/auth/me', { method: 'GET', credentials: 'same-origin' })
  expect(nativeFetch).not.toHaveBeenCalled()
})

test('web: reads the CSRF header from the cookie', () => {
  document.cookie = 'XSRF-TOKEN=from-cookie'

  expect(csrfHeaders()).toEqual({ 'X-XSRF-TOKEN': 'from-cookie' })
})

test('web: has no CSRF header without the cookie', () => {
  expect(csrfHeaders()).toEqual({})
})

test('desktop: sends requests to the server through the native client', async () => {
  desktop()
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  nativeFetch.mockResolvedValue(answer())

  await httpFetch('/api/auth/me', { headers: { Accept: 'application/json' } })

  expect(nativeFetch).toHaveBeenCalledWith(`/api/auth/me`, {
    headers: { Accept: 'application/json' },
  })
  expect(fetchMock).not.toHaveBeenCalled()
})

test('desktop: ignores the cookies of the webview', () => {
  desktop()
  document.cookie = 'XSRF-TOKEN=from-cookie'

  expect(csrfHeaders()).toEqual({})
})

test('desktop: keeps the CSRF token of the last answer, decoded', async () => {
  desktop()
  nativeFetch.mockResolvedValue(answer(['session=s; Path=/; HttpOnly', 'XSRF-TOKEN=e%3Aabc; Path=/']))

  await httpFetch('/api/auth/me')

  expect(csrfHeaders()).toEqual({ 'X-XSRF-TOKEN': 'e:abc' })
})

test('desktop: keeps its token when an answer sets no CSRF cookie', async () => {
  desktop()
  nativeFetch.mockResolvedValueOnce(answer(['XSRF-TOKEN=first; Path=/'])).mockResolvedValueOnce(answer())

  await httpFetch('/api/auth/me')
  await httpFetch('/api/auth/me')

  expect(csrfHeaders()).toEqual({ 'X-XSRF-TOKEN': 'first' })
})

test('desktop: adds the CSRF header to a state-changing request', async () => {
  desktop()
  nativeFetch.mockResolvedValue(answer(['XSRF-TOKEN=token; Path=/']))
  await httpFetch('/api/auth/me')

  await httpFetch('/api/sync/push', { method: 'POST', headers: { Accept: 'application/json' }, body: '{}' })

  const [url, init] = nativeFetch.mock.calls[1] as [string, RequestInit]
  const headers = new Headers(init.headers)
  expect(url).toBe(`/api/sync/push`)
  expect(init.method).toBe('POST')
  expect(init.body).toBe('{}')
  expect(headers.get('X-XSRF-TOKEN')).toBe('token')
  expect(headers.get('Accept')).toBe('application/json')
})

test('desktop: does not add the CSRF header to a read', async () => {
  desktop()
  nativeFetch.mockResolvedValue(answer(['XSRF-TOKEN=token; Path=/']))
  await httpFetch('/api/auth/me')

  await httpFetch('/api/sync/pull', { method: 'GET' })

  const [, init] = nativeFetch.mock.calls[1] as [string, RequestInit]
  expect(new Headers(init.headers).has('X-XSRF-TOKEN')).toBe(false)
})

test('desktop: fetches a token first when a state-changing request has none', async () => {
  desktop()
  nativeFetch
    .mockResolvedValueOnce(answer(['XSRF-TOKEN=fresh; Path=/'], 401))
    .mockResolvedValueOnce(answer([], 204))

  await httpFetch('/api/auth/logout', { method: 'POST' })

  expect(nativeFetch).toHaveBeenCalledTimes(2)
  expect(nativeFetch.mock.calls[0]?.[0]).toBe(`/api/auth/me`)
  const [url, init] = nativeFetch.mock.calls[1] as [string, RequestInit]
  expect(url).toBe(`/api/auth/logout`)
  expect(new Headers(init.headers).get('X-XSRF-TOKEN')).toBe('fresh')
})

test('desktop: forgets the token when the server clears the cookie', async () => {
  desktop()
  nativeFetch
    .mockResolvedValueOnce(answer(['XSRF-TOKEN=token; Path=/']))
    .mockResolvedValueOnce(answer(['XSRF-TOKEN=; Max-Age=0; Path=/']))

  await httpFetch('/api/auth/me')
  await httpFetch('/api/auth/me')

  expect(csrfHeaders()).toEqual({})
})

test('desktop: lets a network failure through to the caller', async () => {
  desktop()
  nativeFetch.mockRejectedValue(new Error('offline'))

  await expect(httpFetch('/api/auth/me')).rejects.toThrow('offline')
})

test('desktop: fetches one token for the requests that start together', async () => {
  desktop()
  nativeFetch.mockImplementation((url: string) =>
    Promise.resolve(url.endsWith('/api/auth/me') ? answer(['XSRF-TOKEN=fresh; Path=/']) : answer([], 204))
  )

  await Promise.all([
    httpFetch('/api/sync/push', { method: 'POST' }),
    httpFetch('/api/auth/logout', { method: 'POST' }),
  ])

  const urls = nativeFetch.mock.calls.map(([url]) => url as string)
  expect(urls.filter((url) => url.endsWith('/api/auth/me'))).toHaveLength(1)
  for (const [, init] of nativeFetch.mock.calls.slice(1) as [string, RequestInit][]) {
    expect(new Headers(init.headers).get('X-XSRF-TOKEN')).toBe('fresh')
  }
})

test('desktop: a request aborted while it waits for the token leaves it to the others', async () => {
  desktop()
  let giveToken: (response: Response) => void = () => undefined
  nativeFetch.mockImplementation((url: string) =>
    url.endsWith('/api/auth/me')
      ? new Promise<Response>((resolve) => (giveToken = resolve))
      : Promise.resolve(answer([], 204))
  )
  const controller = new AbortController()
  const aborted = httpFetch('/api/url-title', { method: 'POST', signal: controller.signal })
  const kept = httpFetch('/api/sync/push', { method: 'POST' })
  await vi.waitFor(() => expect(nativeFetch).toHaveBeenCalledTimes(1))

  controller.abort(new Error('too slow'))

  await expect(aborted).rejects.toThrow('too slow')
  giveToken(answer(['XSRF-TOKEN=fresh; Path=/']))
  expect((await kept).status).toBe(204)
  expect(nativeFetch.mock.calls.map(([url]) => url as string)).toEqual(['/api/auth/me', '/api/sync/push'])
})

test('desktop: tries again for a token after a failed attempt', async () => {
  desktop()
  nativeFetch
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(answer(['XSRF-TOKEN=fresh; Path=/']))
    .mockResolvedValueOnce(answer([], 204))

  await expect(httpFetch('/api/auth/logout', { method: 'POST' })).rejects.toThrow('offline')
  await httpFetch('/api/auth/logout', { method: 'POST' })

  const [, init] = nativeFetch.mock.calls[2] as [string, RequestInit]
  expect(new Headers(init.headers).get('X-XSRF-TOKEN')).toBe('fresh')
})

test('desktop: ignores a CSRF cookie that is not properly encoded', async () => {
  desktop()
  nativeFetch
    .mockResolvedValueOnce(answer(['XSRF-TOKEN=token; Path=/']))
    .mockResolvedValueOnce(answer(['XSRF-TOKEN=%E0%A4%A; Path=/']))

  await httpFetch('/api/auth/me')
  await httpFetch('/api/auth/me')

  expect(csrfHeaders()).toEqual({ 'X-XSRF-TOKEN': 'token' })
})

function csrfRefusal(setCookies: string[] = []): Response {
  const response = new Response(JSON.stringify({ code: 'E_BAD_CSRF_TOKEN', message: 'Invalid' }), { status: 403 })
  vi.spyOn(response.headers, 'getSetCookie').mockReturnValue(setCookies)
  return response
}

function sentTokens(): (string | null)[] {
  return (nativeFetch.mock.calls as [string, RequestInit][]).map(([, init]) =>
    new Headers(init.headers).get('X-XSRF-TOKEN')
  )
}

test('desktop: sends the request again with the fresh token of a CSRF refusal', async () => {
  desktop()
  nativeFetch
    .mockResolvedValueOnce(answer(['XSRF-TOKEN=stale; Path=/']))
    .mockResolvedValueOnce(csrfRefusal(['XSRF-TOKEN=fresh; Path=/']))
    .mockResolvedValueOnce(answer([], 204))
  await httpFetch('/api/auth/me')

  const response = await httpFetch('/api/sync/push', { method: 'POST', body: '{}' })

  expect(response.status).toBe(204)
  expect(sentTokens().slice(1)).toEqual(['stale', 'fresh'])
  const [, init] = nativeFetch.mock.calls[2] as [string, RequestInit]
  expect(init.body).toBe('{}')
})

test('desktop: fetches a new token when the CSRF refusal carries none', async () => {
  desktop()
  nativeFetch
    .mockResolvedValueOnce(answer(['XSRF-TOKEN=stale; Path=/']))
    .mockResolvedValueOnce(csrfRefusal())
    .mockResolvedValueOnce(answer(['XSRF-TOKEN=fresh; Path=/'], 401))
    .mockResolvedValueOnce(answer([], 204))
  await httpFetch('/api/auth/me')

  await httpFetch('/api/sync/push', { method: 'POST' })

  expect(nativeFetch.mock.calls[2]?.[0]).toBe(`/api/auth/me`)
  expect(sentTokens()[3]).toBe('fresh')
})

test('desktop: sends the request again only once after a CSRF refusal', async () => {
  desktop()
  nativeFetch
    .mockResolvedValueOnce(answer(['XSRF-TOKEN=first; Path=/']))
    .mockResolvedValueOnce(csrfRefusal(['XSRF-TOKEN=second; Path=/']))
    .mockResolvedValueOnce(csrfRefusal(['XSRF-TOKEN=third; Path=/']))
  await httpFetch('/api/auth/me')

  const response = await httpFetch('/api/sync/push', { method: 'POST' })

  expect(response.status).toBe(403)
  expect(nativeFetch).toHaveBeenCalledTimes(3)
})

test('desktop: does not send again a request refused for another reason', async () => {
  desktop()
  const forbidden = new Response(JSON.stringify({ code: 'E_PLAN_MCP_NOT_INCLUDED' }), { status: 403 })
  vi.spyOn(forbidden.headers, 'getSetCookie').mockReturnValue([])
  nativeFetch.mockResolvedValueOnce(answer(['XSRF-TOKEN=token; Path=/'])).mockResolvedValueOnce(forbidden)
  await httpFetch('/api/auth/me')

  const response = await httpFetch('/api/tokens', { method: 'POST' })

  expect(response).toBe(forbidden)
  expect(nativeFetch).toHaveBeenCalledTimes(2)
})

test('desktop: reads the CSRF token on an engine without getSetCookie', async () => {
  desktop()
  const joined = 'session=s; Expires=Thu, 01 Jan 2099 00:00:00 GMT, XSRF-TOKEN=e%3Aabc; Path=/'
  const response = new Response('{}')
  // Headers of WebKit before Safari 17: no getSetCookie(), cookies joined by get().
  Object.defineProperty(response, 'headers', {
    value: { get: (name: string) => (name.toLowerCase() === 'set-cookie' ? joined : null) },
  })
  nativeFetch.mockResolvedValue(response)

  await httpFetch('/api/auth/me')

  expect(csrfHeaders()).toEqual({ 'X-XSRF-TOKEN': 'e:abc' })
})

test('phone: sends requests to the server through the native client', async () => {
  vi.stubEnv('MODE', 'mobile')
  vi.stubEnv('VITE_SERVER_URL', SERVER)
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  nativeFetch.mockResolvedValue(answer(['XSRF-TOKEN=from-server; Path=/']))

  await httpFetch('/api/auth/me', { method: 'GET' })

  expect(nativeFetch.mock.calls[0]?.[0]).toBe('/api/auth/me')
  expect(fetchMock).not.toHaveBeenCalled()
  expect(csrfHeaders()).toEqual({ 'X-XSRF-TOKEN': 'from-server' })
})
