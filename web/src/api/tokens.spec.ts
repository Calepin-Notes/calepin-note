import { afterEach, expect, test, vi } from 'vitest'
import { tokensApi } from './tokens'

function respond(status: number, body: unknown) {
  return vi.fn(() => Promise.resolve(new Response(body === null ? null : JSON.stringify(body), { status })))
}

afterEach(() => vi.unstubAllGlobals())

test('lists the tokens', async () => {
  const token = { id: 1, name: 'a', ability: 'read', created_at: 'x', last_used_at: null }
  const fetch = respond(200, { tokens: [token] })
  vi.stubGlobal('fetch', fetch)

  expect(await tokensApi.list()).toEqual([token])
  expect(fetch).toHaveBeenCalledWith('/api/tokens', expect.objectContaining({ method: 'GET' }))
})

test('creates a token and returns its secret', async () => {
  const created = { token: { id: 2 }, secret: 'cpn_x' }
  const fetch = respond(201, created)
  vi.stubGlobal('fetch', fetch)

  expect(await tokensApi.create({ name: 'b', ability: 'read_write' })).toEqual(created)
  expect(fetch).toHaveBeenCalledWith(
    '/api/tokens',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ name: 'b', ability: 'read_write' }) })
  )
})

test('revokes a token', async () => {
  const fetch = respond(204, null)
  vi.stubGlobal('fetch', fetch)

  await tokensApi.revoke(3)

  expect(fetch).toHaveBeenCalledWith('/api/tokens/3', expect.objectContaining({ method: 'DELETE' }))
})
