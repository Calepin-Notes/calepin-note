import { afterEach, expect, test, vi } from 'vitest'
import { ApiError } from './errors'
import { authApi } from './auth'

function respond(status: number, body: unknown) {
  return vi.fn(() => Promise.resolve(new Response(body === null ? null : JSON.stringify(body), { status })))
}

afterEach(() => vi.unstubAllGlobals())

const credentials = { email: 'a@b.test', password: 'secret-password' }

test('a login answers the user of an account without two-factor authentication', async () => {
  const fetch = respond(200, { data: { id: 'u1' } })
  vi.stubGlobal('fetch', fetch)

  expect(await authApi.login(credentials)).toEqual({ id: 'u1' })
  expect(fetch).toHaveBeenCalledWith(
    '/api/auth/login',
    expect.objectContaining({ method: 'POST', body: JSON.stringify(credentials) })
  )
})

test('a login answers the request for the second step when the account has it', async () => {
  vi.stubGlobal('fetch', respond(202, { twoFactorRequired: true }))

  expect(await authApi.login(credentials)).toEqual({ twoFactorRequired: true })
})

test('the second step sends the code and answers the user', async () => {
  const fetch = respond(200, { data: { id: 'u1' } })
  vi.stubGlobal('fetch', fetch)

  expect(await authApi.verifyTwoFactor({ code: '123456' })).toEqual({ id: 'u1' })
  expect(fetch).toHaveBeenCalledWith(
    '/api/auth/two-factor',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ code: '123456' }) })
  )
})

test('the second step takes a recovery code and reports a refused one', async () => {
  const fetch = respond(401, { code: 'E_TWO_FACTOR_INVALID_CODE', message: 'x' })
  vi.stubGlobal('fetch', fetch)

  const error = await authApi.verifyTwoFactor({ recoveryCode: 'K7QMX-4TPRD' }).catch((caught) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect((error as ApiError).code).toBe('E_TWO_FACTOR_INVALID_CODE')
  expect(fetch).toHaveBeenCalledWith(
    '/api/auth/two-factor',
    expect.objectContaining({ body: JSON.stringify({ recoveryCode: 'K7QMX-4TPRD' }) })
  )
})

test('giving up the second step asks the server to forget the pending sign-in', async () => {
  const fetch = respond(204, null)
  vi.stubGlobal('fetch', fetch)

  expect(await authApi.cancelTwoFactor()).toBeNull()
  expect(fetch).toHaveBeenCalledWith('/api/auth/two-factor', expect.objectContaining({ method: 'DELETE' }))
})
