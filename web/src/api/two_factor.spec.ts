import { afterEach, expect, test, vi } from 'vitest'
import { ApiError } from './errors'
import { twoFactorApi } from './two_factor'

function respond(status: number, body: unknown) {
  return vi.fn(() => Promise.resolve(new Response(body === null ? null : JSON.stringify(body), { status })))
}

afterEach(() => vi.unstubAllGlobals())

test('starts the enrolment with the password and answers the secret', async () => {
  const answer = { secret: 'JBSWY3DPEHPK3PXP', otpauthUrl: 'otpauth://totp/x?secret=JBSWY3DPEHPK3PXP' }
  const fetch = respond(200, answer)
  vi.stubGlobal('fetch', fetch)

  expect(await twoFactorApi.setup({ password: 'pw' })).toEqual(answer)
  expect(fetch).toHaveBeenCalledWith(
    '/api/account/two-factor/setup',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ password: 'pw' }) })
  )
})

test('confirms with a code and answers the recovery codes', async () => {
  const fetch = respond(200, { recoveryCodes: ['AAAAA-BBBBB'] })
  vi.stubGlobal('fetch', fetch)

  expect(await twoFactorApi.confirm({ code: '123456' })).toEqual({ recoveryCodes: ['AAAAA-BBBBB'] })
  expect(fetch).toHaveBeenCalledWith(
    '/api/account/two-factor/confirm',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ code: '123456' }) })
  )
})

test('asks for new recovery codes with the password and a code', async () => {
  const fetch = respond(200, { recoveryCodes: ['CCCCC-DDDDD'] })
  vi.stubGlobal('fetch', fetch)
  const input = { password: 'pw', code: '123456' }

  expect(await twoFactorApi.regenerateRecoveryCodes(input)).toEqual({ recoveryCodes: ['CCCCC-DDDDD'] })
  expect(fetch).toHaveBeenCalledWith(
    '/api/account/two-factor/recovery-codes',
    expect.objectContaining({ method: 'POST', body: JSON.stringify(input) })
  )
})

test('turns it off with the password and a recovery code', async () => {
  const fetch = respond(204, null)
  vi.stubGlobal('fetch', fetch)
  const input = { password: 'pw', recoveryCode: 'K7QMX-4TPRD' }

  expect(await twoFactorApi.disable(input)).toBeNull()
  expect(fetch).toHaveBeenCalledWith(
    '/api/account/two-factor',
    expect.objectContaining({ method: 'DELETE', body: JSON.stringify(input) })
  )
})

test('reports the code of a refusal', async () => {
  vi.stubGlobal('fetch', respond(409, { code: 'E_TWO_FACTOR_ALREADY_ENABLED', message: 'x' }))

  const error = await twoFactorApi.setup({ password: 'pw' }).catch((caught) => caught)

  expect(error).toBeInstanceOf(ApiError)
  expect((error as ApiError).status).toBe(409)
  expect((error as ApiError).code).toBe('E_TWO_FACTOR_ALREADY_ENABLED')
})
