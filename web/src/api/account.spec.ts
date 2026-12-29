import { afterEach, expect, test, vi } from 'vitest'
import { accountApi } from './account'
import { syncClientId } from './sync'

afterEach(() => vi.unstubAllGlobals())

test('updates the time zone and returns the profile', async () => {
  const user = { id: 'u1', timeZone: 'Europe/Paris' }
  const fetch = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ data: user }), { status: 200 })))
  vi.stubGlobal('fetch', fetch)

  expect(await accountApi.update({ timeZone: 'Europe/Paris' })).toEqual(user)
  // The tab names itself: it ignores the signal of its own change.
  expect(fetch).toHaveBeenCalledWith(
    '/api/account',
    expect.objectContaining({
      method: 'PATCH',
      headers: expect.objectContaining({ 'X-Sync-Client': syncClientId }) as unknown,
    })
  )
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
