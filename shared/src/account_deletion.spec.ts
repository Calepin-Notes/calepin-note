import { expect, test } from 'vitest'
import {
  accountDeletionErrorCodes,
  accountDeletionGraceDays,
  accountPurgeDate,
  isAccountDueForPurge,
  isAccountPendingDeletionBody,
} from './account_deletion.js'

const deletedAt = new Date('2026-12-12T10:00:00.000Z')

test('purges an account 30 days after its deletion', () => {
  expect(accountDeletionGraceDays).toBe(30)
  expect(accountPurgeDate(deletedAt).toISOString()).toBe('2027-01-11T10:00:00.000Z')
})

test('is not due for purge before the end of the grace period', () => {
  expect(isAccountDueForPurge(deletedAt, new Date('2027-01-11T09:59:59.999Z'))).toBe(false)
})

test('is due for purge at the end of the grace period and after it', () => {
  expect(isAccountDueForPurge(deletedAt, new Date('2027-01-11T10:00:00.000Z'))).toBe(true)
  expect(isAccountDueForPurge(deletedAt, new Date('2027-03-01T00:00:00.000Z'))).toBe(true)
})

test('recognises the pending-deletion error body', () => {
  const body = {
    code: accountDeletionErrorCodes.pendingDeletion,
    message: 'pending',
    purgeAt: '2027-01-11T10:00:00.000Z',
  }

  expect(isAccountPendingDeletionBody(body)).toBe(true)
})

test('refuses other bodies, a missing purge date and non-objects', () => {
  expect(isAccountPendingDeletionBody({ code: 'E_INVALID_CREDENTIALS', message: '' })).toBe(false)
  expect(isAccountPendingDeletionBody({ code: accountDeletionErrorCodes.pendingDeletion })).toBe(
    false
  )
  expect(isAccountPendingDeletionBody(null)).toBe(false)
  expect(isAccountPendingDeletionBody('E_ACCOUNT_PENDING_DELETION')).toBe(false)
})
