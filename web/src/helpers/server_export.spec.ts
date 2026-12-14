import { expect, test } from 'vitest'
import { ApiError } from '@/api/errors'
import { serverExportErrorKey } from './server_export'

test('explains the hourly limit of the full export', () => {
  expect(serverExportErrorKey(new ApiError(429, 'E_TOO_MANY_REQUESTS'))).toBe('export.server.tooMany')
})

test('falls back to the common messages', () => {
  expect(serverExportErrorKey(new ApiError(0, 'E_NETWORK'))).toBe('common.errors.network')
  expect(serverExportErrorKey(new ApiError(500, 'E_UNKNOWN'))).toBe('common.errors.unknown')
  expect(serverExportErrorKey(new Error('boom'))).toBe('common.errors.unknown')
})
