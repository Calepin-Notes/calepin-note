import { afterEach, expect, test, vi } from 'vitest'
import { ApiError } from './errors'
import { attachmentHeaders, attachmentsApi } from './attachments'
import { nativeFetch } from './native_fetch'
import { resetDesktopCsrf } from './transport'

vi.mock('@/api/native_fetch', () => ({ nativeFetch: vi.fn() }))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  resetDesktopCsrf()
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
})

function mockFetch(response: Response | Error) {
  const fetchMock = vi
    .fn()
    .mockImplementation(() =>
      response instanceof Error ? Promise.reject(response) : Promise.resolve(response)
    )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const meta = { noteId: 'n1', filename: 'café.webp', sha256: 'abc' }

test('uploads the raw file with its metadata, CSRF and expected user headers', async () => {
  document.cookie = 'XSRF-TOKEN=token'
  const fetchMock = mockFetch(new Response(JSON.stringify({ data: { id: 'f1' } }), { status: 201 }))
  const blob = new Blob(['bytes'], { type: 'image/webp' })

  const stored = await attachmentsApi.upload('f1', blob, meta, 'u1')

  const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  const headers = init.headers as Record<string, string>
  expect(path).toBe('/api/attachments/f1')
  expect(init.method).toBe('PUT')
  expect(init.body).toBe(blob)
  expect(headers['Content-Type']).toBe('image/webp')
  expect(headers[attachmentHeaders.noteId]).toBe('n1')
  expect(headers[attachmentHeaders.filename]).toBe('caf%C3%A9.webp')
  expect(headers[attachmentHeaders.sha256]).toBe('abc')
  expect(headers['X-XSRF-TOKEN']).toBe('token')
  expect(headers['X-Expected-User']).toBe('u1')
  expect(stored).toEqual({ id: 'f1' })
})

test('accepts an upload answer without a body', async () => {
  mockFetch(new Response(null, { status: 200 }))

  expect(await attachmentsApi.upload('f1', new Blob(['x'], { type: 'image/png' }), meta, 'u1')).toBeNull()
})

test('translates an error answer to an ApiError with its code', async () => {
  mockFetch(new Response(JSON.stringify({ message: 'big', code: 'E_ATTACHMENT_TOO_LARGE' }), { status: 413 }))

  const error = await attachmentsApi.upload('f1', new Blob(['x']), meta, 'u1').catch((e: unknown) => e)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 413, code: 'E_ATTACHMENT_TOO_LARGE' })
})

const tooMany = (headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ code: 'E_TOO_MANY_REQUESTS', message: 'x' }), { status: 429, headers })

test('a 429 carries the wait the server asks for, and none without the header', async () => {
  mockFetch(tooMany({ 'Retry-After': '42' }))
  await expect(attachmentsApi.upload('f1', new Blob(['x']), meta, 'u1')).rejects.toMatchObject({
    status: 429,
    retryAfterMs: 42_000,
  })

  mockFetch(tooMany())
  await expect(attachmentsApi.remove('f1', 'u1')).rejects.toMatchObject({ status: 429, retryAfterMs: null })
})

test('desktop: a 429 of the native transport carries the wait too', async () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubEnv('VITE_SERVER_URL', 'https://notes.example.test')
  vi.mocked(nativeFetch).mockImplementation(async (_path, init) =>
    init?.method === 'PUT' ? tooMany({ 'retry-after': '42' }) : new Response('{}')
  )

  await expect(attachmentsApi.upload('f1', new Blob(['x']), meta, 'u1')).rejects.toMatchObject({
    status: 429,
    retryAfterMs: 42_000,
  })
})

test('reports a cut connection as a network error', async () => {
  mockFetch(new TypeError('Failed to fetch'))

  const error = await attachmentsApi.upload('f1', new Blob(['x']), meta, 'u1').catch((e: unknown) => e)

  expect((error as ApiError).isNetworkError).toBe(true)
})

test('downloads the bytes', async () => {
  const fetchMock = mockFetch(new Response('data', { headers: { 'Content-Type': 'image/png' } }))

  const blob = await attachmentsApi.download('f1', 'u1')

  expect(await blob.text()).toBe('data')
  expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/attachments/f1')
})

test('deletes with the CSRF header', async () => {
  document.cookie = 'XSRF-TOKEN=token'
  const fetchMock = mockFetch(new Response(null, { status: 204 }))

  await attachmentsApi.remove('f1', 'u1')

  const init = fetchMock.mock.calls[0]?.[1] as RequestInit
  expect(init.method).toBe('DELETE')
  expect((init.headers as Record<string, string>)['X-XSRF-TOKEN']).toBe('token')
})
