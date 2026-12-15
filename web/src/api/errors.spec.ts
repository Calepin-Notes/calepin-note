import { expect, test } from 'vitest'
import { ApiError, errorMessageKey, toApiError } from './errors'

test('maps VineJS validation errors by field', () => {
  const error = toApiError(422, { errors: [{ field: 'email', rule: 'email', message: 'bad' }] })
  expect(error.code).toBe('E_VALIDATION_ERROR')
  expect(error.fields.email).toEqual({ rule: 'email', message: 'bad' })
})

test('keeps the code of a domain error', () => {
  expect(toApiError(409, { code: 'E_EMAIL_TAKEN', message: 'x' }).code).toBe('E_EMAIL_TAKEN')
})

test('keeps the fields of a domain error beyond its code and message', () => {
  const body = { code: 'E_ACCOUNT_PENDING_DELETION', message: 'x', purgeAt: '2027-01-11T10:00:00.000Z' }

  expect(toApiError(403, body).details).toEqual({ purgeAt: '2027-01-11T10:00:00.000Z' })
  expect(toApiError(409, { code: 'E_EMAIL_TAKEN', message: 'x' }).details).toEqual({})
})

test('falls back to an unknown error', () => {
  expect(toApiError(500, 'oops').code).toBe('E_UNKNOWN')
})

test('chooses the message key', () => {
  expect(errorMessageKey(new ApiError(0, 'E_NETWORK'))).toBe('common.errors.network')
  expect(errorMessageKey(new ApiError(400, 'E_INVALID_TOKEN'))).toBe('common.errors.E_INVALID_TOKEN')
  expect(errorMessageKey(new ApiError(409, 'E_TWO_FACTOR_SETUP_EXPIRED'))).toBe(
    'common.errors.E_TWO_FACTOR_SETUP_EXPIRED'
  )
  expect(errorMessageKey(new ApiError(401, 'E_ACCOUNT_RESTORE_EXPIRED'))).toBe(
    'common.errors.E_ACCOUNT_RESTORE_EXPIRED'
  )
  expect(errorMessageKey(new ApiError(400, 'E_WRONG_PASSWORD'))).toBe('common.errors.E_WRONG_PASSWORD')
  expect(errorMessageKey(new ApiError(422, 'E_EMAIL_UNCHANGED'))).toBe('common.errors.E_EMAIL_UNCHANGED')
  expect(errorMessageKey(new ApiError(500, 'E_WHATEVER'))).toBe('common.errors.unknown')
  expect(errorMessageKey(new Error('x'))).toBe('common.errors.unknown')
})

test('has a message for the plan entitlement errors', () => {
  expect(errorMessageKey(new ApiError(403, 'E_TOKEN_LIMIT_REACHED'))).toBe(
    'common.errors.E_TOKEN_LIMIT_REACHED'
  )
  expect(errorMessageKey(new ApiError(403, 'E_PLAN_MCP_NOT_INCLUDED'))).toBe(
    'common.errors.E_PLAN_MCP_NOT_INCLUDED'
  )
})
