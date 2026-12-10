import { afterEach, expect, test, vi } from 'vitest'
import { expectedUserHeader, syncErrorCodes, type TaskChecksResponse } from '@calepin/shared'
import { ApiError } from './errors'
import { statsApi, statsTransportFor } from './stats'

const page: TaskChecksResponse = {
  checks: [{ id: 'r1', at: '2026-12-09T10:00:00.000Z', count: 2 }],
  next_since: '2026-12-09T10:00:00.000Z',
  has_more: false,
}

function respond(status: number, body: unknown) {
  return vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })))
}

afterEach(() => vi.unstubAllGlobals())

test('asks for the whole history when there is no cursor, naming the expected user', async () => {
  const fetch = respond(200, page)
  vi.stubGlobal('fetch', fetch)

  expect(await statsApi.taskChecks(null, 'user-1')).toEqual(page)
  expect(fetch).toHaveBeenCalledWith(
    '/api/stats/task-checks',
    expect.objectContaining({
      method: 'GET',
      credentials: 'same-origin',
      headers: expect.objectContaining({ [expectedUserHeader]: 'user-1' }),
    })
  )
})

test('sends the cursor back verbatim', async () => {
  const fetch = respond(200, page)
  vi.stubGlobal('fetch', fetch)

  await statsApi.taskChecks('2026-12-09T10:00:00.000Z', 'user-1')

  const [url] = fetch.mock.calls[0] as unknown as [string]
  expect(new URL(url, 'http://localhost').searchParams.get('since')).toBe('2026-12-09T10:00:00.000Z')
})

test('URL-encodes a cursor with a time zone offset', async () => {
  const fetch = respond(200, page)
  vi.stubGlobal('fetch', fetch)

  await statsApi.taskChecks('2026-12-09T11:00:00.000+01:00', 'user-1')

  const [url] = fetch.mock.calls[0] as unknown as [string]
  expect(url).toBe('/api/stats/task-checks?since=2026-12-09T11%3A00%3A00.000%2B01%3A00')
})

test('accepts an answer wrapped in data', async () => {
  vi.stubGlobal('fetch', respond(200, { data: page }))

  expect(await statsApi.taskChecks(null, 'user-1')).toEqual(page)
})

test('raises the session mismatch, the rate limit and network failures as ApiError', async () => {
  vi.stubGlobal('fetch', respond(409, { code: syncErrorCodes.sessionUserMismatch, message: 'x' }))
  await expect(statsApi.taskChecks(null, 'user-1')).rejects.toMatchObject({
    status: 409,
    code: syncErrorCodes.sessionUserMismatch,
  })

  vi.stubGlobal('fetch', respond(429, { code: 'E_TOO_MANY_REQUESTS', message: 'x' }))
  await expect(statsApi.taskChecks(null, 'user-1')).rejects.toMatchObject({ status: 429 })

  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('offline')))
  )
  const error = await statsApi.taskChecks(null, 'user-1').catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(ApiError)
  expect((error as ApiError).isNetworkError).toBe(true)
})

test('the transport of a user calls the endpoint on their behalf', async () => {
  const fetch = respond(200, page)
  vi.stubGlobal('fetch', fetch)

  expect(await statsTransportFor('user-2').taskChecks(null)).toEqual(page)
  expect(fetch).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({ headers: expect.objectContaining({ [expectedUserHeader]: 'user-2' }) })
  )
})
