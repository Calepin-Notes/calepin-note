import { expect, test } from 'vitest'
import { ApiError } from '@/api/errors'
import {
  classifySyncError,
  isRefusedBatch,
  isRetryable,
  requestedWait,
  pullsAfterPushFailure,
} from './sync_errors'

test('a network failure means offline', () => {
  expect(classifySyncError(new ApiError(0, 'E_NETWORK'))).toBe('offline')
})

test('a 401 means the session expired', () => {
  expect(classifySyncError(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))).toBe('auth')
})

test('a session of another account has its own problem', () => {
  expect(classifySyncError(new ApiError(409, 'E_SESSION_USER_MISMATCH'))).toBe('account')
})

test('other HTTP errors are server problems', () => {
  expect(classifySyncError(new ApiError(503, 'E_UNKNOWN'))).toBe('server')
  expect(classifySyncError(new ApiError(422, 'E_VALIDATION_ERROR'))).toBe('server')
  expect(classifySyncError(new ApiError(409, 'E_CONFLICT'))).toBe('server')
  expect(classifySyncError(new ApiError(429, 'E_TOO_MANY_REQUESTS'))).toBe('server')
})

test('an error that is not an API answer comes from the local database', () => {
  expect(classifySyncError(new Error('QuotaExceededError'))).toBe('local')
  expect(classifySyncError(undefined)).toBe('local')
})

test('an expired session or another account stops retries', () => {
  expect(isRetryable('offline')).toBe(true)
  expect(isRetryable('server')).toBe(true)
  expect(isRetryable('local')).toBe(true)
  expect(isRetryable('auth')).toBe(false)
  expect(isRetryable('account')).toBe(false)
})

test('pulls after a server or local push failure, not offline or signed out', () => {
  expect(pullsAfterPushFailure('server')).toBe(true)
  expect(pullsAfterPushFailure('local')).toBe(true)
  expect(pullsAfterPushFailure('offline')).toBe(false)
  expect(pullsAfterPushFailure('auth')).toBe(false)
  expect(pullsAfterPushFailure('account')).toBe(false)
})

test('only 400, 413 and 422 refuse the batch content', () => {
  expect([400, 413, 422].map((status) => isRefusedBatch(new ApiError(status, 'E')))).toEqual([
    true,
    true,
    true,
  ])
  expect([401, 403, 404, 409, 429, 500].map((status) => isRefusedBatch(new ApiError(status, 'E')))).toEqual(
    Array(6).fill(false)
  )
  expect(isRefusedBatch(new Error('boom'))).toBe(false)
})

test('reads the wait a 429 asks for', () => {
  expect(requestedWait(new ApiError(429, 'E_TOO_MANY_REQUESTS', {}, {}, 42_000))).toBe(42_000)
  expect(requestedWait(new ApiError(429, 'E_TOO_MANY_REQUESTS'))).toBe(0)
  expect(requestedWait(new Error('local'))).toBe(0)
})
