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

test('confirms an e-mail change with the token of its link', async () => {
  const fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })))
  vi.stubGlobal('fetch', fetch)

  await accountApi.confirmEmailChange({ token: 'abc' })

  expect(fetch).toHaveBeenCalledWith(
    '/api/account/email/confirm',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ token: 'abc' }) })
  )
})
