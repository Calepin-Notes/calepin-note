import { expect, test } from 'vitest'
import { ApiError } from '@/api/errors'
import { classifySyncError, isRetryable } from './sync_errors'

test('a network failure means offline', () => {
  expect(classifySyncError(new ApiError(0, 'E_NETWORK'))).toBe('offline')
})

test('a 401 means the session expired', () => {
  expect(classifySyncError(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))).toBe('auth')
})

test('a session of another account stops sync like an expired one', () => {
  expect(classifySyncError(new ApiError(409, 'E_SESSION_USER_MISMATCH'))).toBe('auth')
})

test('other HTTP errors and unexpected errors are server problems', () => {
  expect(classifySyncError(new ApiError(503, 'E_UNKNOWN'))).toBe('server')
  expect(classifySyncError(new ApiError(422, 'E_VALIDATION_ERROR'))).toBe('server')
  expect(classifySyncError(new ApiError(409, 'E_CONFLICT'))).toBe('server')
  expect(classifySyncError(new Error('boom'))).toBe('server')
})

test('only an expired session stops retries', () => {
  expect(isRetryable('offline')).toBe(true)
  expect(isRetryable('server')).toBe(true)
  expect(isRetryable('auth')).toBe(false)
})
