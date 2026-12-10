import { describe, expect, test } from 'vitest'
import { ApiError } from '@/api/errors'
import { classifyUploadError } from './attachment_upload'

describe('classifyUploadError', () => {
  test.each([
    [new ApiError(0, 'E_NETWORK'), 'retry'],
    [new ApiError(500, 'E_UNKNOWN'), 'retry'],
    [new ApiError(503, 'E_UNKNOWN'), 'retry'],
    [new ApiError(429, 'E_TOO_MANY_REQUESTS'), 'retry'],
    [new ApiError(404, 'E_ATTACHMENT_NOT_FOUND'), 'retry'],
    [new ApiError(401, 'E_UNKNOWN'), 'halt'],
    [new ApiError(409, 'E_SESSION_USER_MISMATCH'), 'halt'],
    [new ApiError(413, 'E_ATTACHMENT_TOO_LARGE'), 'failed'],
    [new ApiError(413, 'E_ATTACHMENT_QUOTA_EXCEEDED'), 'failed'],
    [new ApiError(415, 'E_ATTACHMENT_UNSUPPORTED_TYPE'), 'failed'],
    [new ApiError(409, 'E_ATTACHMENT_CONFLICT'), 'failed'],
    [new ApiError(422, 'E_ATTACHMENT_CHECKSUM_MISMATCH'), 'failed'],
  ])('classifies %o as %s', (error, expected) => {
    expect(classifyUploadError(error)).toBe(expected)
  })

  test('retries an error that is not an API error (a local failure)', () => {
    expect(classifyUploadError(new Error('IndexedDB'))).toBe('retry')
  })
})
