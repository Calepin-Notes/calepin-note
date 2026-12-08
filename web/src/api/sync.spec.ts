import { afterEach, expect, test, vi } from 'vitest'
import { syncApi, unwrapData } from './sync'

const pulled = { changes: [], next_seq: 7, has_more: false }

function mockFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
})

test('pulls since a cursor with a page size', async () => {
  const fetchMock = mockFetch(pulled)

  expect(await syncApi.pull(5, 500)).toEqual(pulled)
  expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/sync/pull?since=5&limit=500')
})

test('pushes mutations with the CSRF header', async () => {
  document.cookie = 'XSRF-TOKEN=token'
  const fetchMock = mockFetch({ results: [] })

  expect(await syncApi.push([])).toEqual({ results: [] })
  const init = fetchMock.mock.calls[0]?.[1] as RequestInit
  expect(init.method).toBe('POST')
  expect(JSON.parse(String(init.body))).toEqual({ mutations: [] })
  expect((init.headers as Record<string, string>)['X-XSRF-TOKEN']).toBe('token')
})

test('accepts a body wrapped in data', async () => {
  mockFetch({ data: pulled })

  expect(await syncApi.pull(0, 500)).toEqual(pulled)
})

test('unwraps only an object data field', () => {
  expect(unwrapData({ data: { results: [] } })).toEqual({ results: [] })
  expect(unwrapData({ results: [] })).toEqual({ results: [] })
})

test('a 401 is raised as an API error', async () => {
  mockFetch({ code: 'E_UNAUTHORIZED_ACCESS' }, 401)

  await expect(syncApi.pull(0, 500)).rejects.toMatchObject({ status: 401 })
})
