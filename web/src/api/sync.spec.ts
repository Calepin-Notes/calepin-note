import { afterEach, expect, test, vi } from 'vitest'
import { syncApi, syncClientId, syncTransportFor, unwrapData } from './sync'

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

test('pulls since a cursor with a page size, agent activity, attachments, public links and prompts included', async () => {
  const fetchMock = mockFetch(pulled)

  expect(await syncApi.pull(5, 500, 'u1')).toEqual(pulled)
  expect(fetchMock.mock.calls[0]?.[0]).toBe(
    '/api/sync/pull?since=5&limit=500&include_activity=true&include_attachments=1&include_shares=1&include_assistant_prompts=1'
  )
})

test('tags each push with the id of this tab', async () => {
  const fetchMock = mockFetch({ results: [] })

  await syncApi.push([], 'u1')

  const headers = (fetchMock.mock.calls[0]?.[1] as RequestInit).headers as Record<string, string>
  expect(headers['X-Sync-Client']).toBe(syncClientId)
  expect(syncClientId).toMatch(/^[0-9a-f-]{36}$/)
})

test('pushes mutations with the CSRF header', async () => {
  document.cookie = 'XSRF-TOKEN=token'
  const fetchMock = mockFetch({ results: [] })

  expect(await syncApi.push([], 'u1')).toEqual({ results: [] })
  const init = fetchMock.mock.calls[0]?.[1] as RequestInit
  expect(init.method).toBe('POST')
  expect(JSON.parse(String(init.body))).toEqual({ mutations: [] })
  expect((init.headers as Record<string, string>)['X-XSRF-TOKEN']).toBe('token')
})

test('accepts a body wrapped in data', async () => {
  mockFetch({ data: pulled })

  expect(await syncApi.pull(0, 500, 'u1')).toEqual(pulled)
})

test('unwraps only an object data field', () => {
  expect(unwrapData({ data: { results: [] } })).toEqual({ results: [] })
  expect(unwrapData({ results: [] })).toEqual({ results: [] })
})

test('a 401 is raised as an API error', async () => {
  mockFetch({ code: 'E_UNAUTHORIZED_ACCESS' }, 401)

  await expect(syncApi.pull(0, 500, 'u1')).rejects.toMatchObject({ status: 401 })
})

test('sends the expected user on push and pull', async () => {
  const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify(pulled)))
  vi.stubGlobal('fetch', fetchMock)
  const transport = syncTransportFor('u1')

  await transport.push([])
  await transport.pull(0, 500)

  for (const call of fetchMock.mock.calls) {
    expect(((call[1] as RequestInit).headers as Record<string, string>)['X-Expected-User']).toBe('u1')
  }
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('a session of another account is raised as an API error', async () => {
  mockFetch({ code: 'E_SESSION_USER_MISMATCH' }, 409)

  await expect(syncApi.push([], 'u1')).rejects.toMatchObject({ status: 409, code: 'E_SESSION_USER_MISMATCH' })
})
