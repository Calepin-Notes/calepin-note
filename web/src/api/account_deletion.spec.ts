import { afterEach, expect, test, vi } from 'vitest'
import { ApiError } from './errors'
import { accountDeletionApi } from './account_deletion'

function respond(status: number, body: unknown) {
  return vi.fn(() => Promise.resolve(new Response(body === null ? null : JSON.stringify(body), { status })))
}

afterEach(() => vi.unstubAllGlobals())

test('deletes the account with the password and answers the purge date', async () => {
  const fetch = respond(200, { purgeAt: '2027-01-11T10:00:00.000Z' })
  vi.stubGlobal('fetch', fetch)

  expect(await accountDeletionApi.delete({ password: 'pw', code: '123456' })).toEqual({
    purgeAt: '2027-01-11T10:00:00.000Z',
  })
  expect(fetch).toHaveBeenCalledWith(
    '/api/account',
    expect.objectContaining({ method: 'DELETE', body: JSON.stringify({ password: 'pw', code: '123456' }) })
  )
})

test('restores the account and answers the user', async () => {
  const fetch = respond(200, { data: { id: 'u1' } })
  vi.stubGlobal('fetch', fetch)

  expect(await accountDeletionApi.restore()).toEqual({ id: 'u1' })
  expect(fetch).toHaveBeenCalledWith('/api/account/restore', expect.objectContaining({ method: 'POST' }))
})

test('turns a refusal into an ApiError', async () => {
  vi.stubGlobal('fetch', respond(401, { code: 'E_ACCOUNT_RESTORE_EXPIRED', message: 'Sign in again' }))

  const error = await accountDeletionApi.restore().catch((caught: unknown) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 401, code: 'E_ACCOUNT_RESTORE_EXPIRED' })
})
