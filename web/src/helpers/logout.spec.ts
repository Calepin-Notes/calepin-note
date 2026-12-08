import { expect, test } from 'vitest'
import { ApiError } from '@/api/errors'
import { logoutFailureOutcome } from './logout'

test('retries later when the server cannot be reached or fails', () => {
  expect(logoutFailureOutcome(new ApiError(0, 'E_NETWORK'))).toBe('retry')
  expect(logoutFailureOutcome(new ApiError(503, 'E_UNKNOWN'))).toBe('retry')
  expect(logoutFailureOutcome(new Error('boom'))).toBe('retry')
})

test('considers the session closed when the server refuses it', () => {
  expect(logoutFailureOutcome(new ApiError(401, 'E_UNAUTHORIZED_ACCESS'))).toBe('closed')
  expect(logoutFailureOutcome(new ApiError(403, 'E_BAD_CSRF_TOKEN'))).toBe('closed')
})
