import { afterEach, expect, test, vi } from 'vitest'
import { parseGithubPermalink, type GithubPermalink } from '@calepin/shared'
import { fetchGithubFile } from './github'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function permalink(url = 'https://github.com/acme/tools/blob/main/src/my%20file.ts#L2-L3'): GithubPermalink {
  const link = parseGithubPermalink(url)
  if (!link) throw new Error('link expected')
  return link
}

function mockFetch(answer: Response | Error | ((init: RequestInit) => Promise<Response>)) {
  const fetchMock = vi.fn().mockImplementation((_url: string, init: RequestInit) => {
    if (typeof answer === 'function') return answer(init)
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

test('fetches the raw file without cookies, referrer or redirect', async () => {
  const fetchMock = mockFetch(new Response('one\ntwo\n'))

  const result = await fetchGithubFile(permalink())

  expect(result).toEqual({ ok: true, content: 'one\ntwo\n' })
  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('https://raw.githubusercontent.com/acme/tools/main/src/my%20file.ts')
  expect(init.credentials).toBe('omit')
  expect(init.referrerPolicy).toBe('no-referrer')
  expect(init.redirect).toBe('error')
  expect(init.method).toBe('GET')
  expect(init.headers).toBeUndefined()
  expect(init.body).toBeUndefined()
  expect(init.signal).toBeInstanceOf(AbortSignal)
})

test('reads multi-byte text split across chunks', async () => {
  const bytes = new TextEncoder().encode('héllo')
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes.slice(0, 2))
      controller.enqueue(bytes.slice(2))
      controller.close()
    },
  })
  mockFetch(new Response(body))

  expect(await fetchGithubFile(permalink())).toEqual({ ok: true, content: 'héllo' })
})

test('tells a missing file from other refusals', async () => {
  mockFetch(new Response('404: Not Found', { status: 404 }))
  expect(await fetchGithubFile(permalink())).toEqual({ ok: false, reason: 'not_found' })

  mockFetch(new Response('', { status: 429 }))
  expect(await fetchGithubFile(permalink())).toEqual({ ok: false, reason: 'network' })

  mockFetch(new Response('', { status: 500 }))
  expect(await fetchGithubFile(permalink())).toEqual({ ok: false, reason: 'network' })
})

test('refuses a file announced as too large without reading it', async () => {
  const response = new Response('small', { headers: { 'content-length': '5000' } })
  const read = vi.spyOn(response, 'arrayBuffer')
  mockFetch(response)

  expect(await fetchGithubFile(permalink(), { maxBytes: 1000 })).toEqual({ ok: false, reason: 'too_large' })
  expect(read).not.toHaveBeenCalled()
})

test('stops reading a body that turns out too large', async () => {
  mockFetch(new Response('x'.repeat(2000)))

  expect(await fetchGithubFile(permalink(), { maxBytes: 1000 })).toEqual({ ok: false, reason: 'too_large' })
})

test('reports a network error instead of throwing', async () => {
  mockFetch(new TypeError('Failed to fetch'))

  expect(await fetchGithubFile(permalink())).toEqual({ ok: false, reason: 'network' })
})

test('gives up after the timeout', async () => {
  mockFetch(
    (init) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
      })
  )

  expect(await fetchGithubFile(permalink(), { timeoutMs: 20 })).toEqual({ ok: false, reason: 'network' })
})
