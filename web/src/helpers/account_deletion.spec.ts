import { expect, test } from 'vitest'
import { ApiError, toApiError } from '@/api/errors'
import { pendingDeletionPurgeAt, purgeDateFromQuery } from './account_deletion'

const purgeAt = '2027-01-11T10:00:00.000Z'

test('reads the purge date of a pending-deletion refusal', () => {
  const error = toApiError(403, { code: 'E_ACCOUNT_PENDING_DELETION', message: 'pending', purgeAt })

  expect(pendingDeletionPurgeAt(error)).toBe(purgeAt)
})

test('answers null for any other error', () => {
  expect(pendingDeletionPurgeAt(new ApiError(400, 'E_INVALID_CREDENTIALS'))).toBeNull()
  expect(pendingDeletionPurgeAt(new ApiError(403, 'E_ACCOUNT_PENDING_DELETION'))).toBeNull()
  expect(pendingDeletionPurgeAt(new Error('boom'))).toBeNull()
  expect(pendingDeletionPurgeAt(undefined)).toBeNull()
})

test('takes a purge date from the query only when it is a date', () => {
  expect(purgeDateFromQuery(purgeAt)).toBe(purgeAt)
  expect(purgeDateFromQuery('not a date')).toBeNull()
  expect(purgeDateFromQuery(['2027-01-11'])).toBeNull()
  expect(purgeDateFromQuery(undefined)).toBeNull()
})
