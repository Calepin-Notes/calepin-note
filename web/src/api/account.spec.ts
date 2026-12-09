import { afterEach, expect, test, vi } from 'vitest'
import { accountApi } from './account'

afterEach(() => vi.unstubAllGlobals())

test('updates the time zone and returns the profile', async () => {
  const user = { id: 'u1', timeZone: 'Europe/Paris' }
  const fetch = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ data: user }), { status: 200 })))
  vi.stubGlobal('fetch', fetch)

  expect(await accountApi.update({ timeZone: 'Europe/Paris' })).toEqual(user)
  expect(fetch).toHaveBeenCalledWith('/api/account', expect.objectContaining({ method: 'PATCH' }))
})
