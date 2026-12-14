import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { accountDeletionErrorCodes } from '@calepin/shared'
import DomainException from '#exceptions/domain_exception'
import { InvalidCredentialsError } from '#exceptions/auth_errors'
import { AccountPendingDeletionError, AccountRestoreExpiredError } from '#exceptions/account_errors'

test.group('AccountPendingDeletionError', () => {
  test('is a 403 with its own code', ({ assert }) => {
    const error = new AccountPendingDeletionError(DateTime.now())

    assert.instanceOf(error, DomainException)
    assert.equal(error.status, 403)
    assert.equal(error.code, accountDeletionErrorCodes.pendingDeletion)
  })

  test('adds the purge date, in UTC ISO 8601, to the error body', ({ assert }) => {
    const purgeAt = DateTime.fromISO('2027-01-11T11:00:00.000+01:00')

    const error = new AccountPendingDeletionError(purgeAt)

    assert.deepEqual(error.details, { purgeAt: '2027-01-11T10:00:00.000Z' })
  })
})

test.group('AccountRestoreExpiredError', () => {
  test('is a 401 with its own code and no extra field', ({ assert }) => {
    const error = new AccountRestoreExpiredError()

    assert.equal(error.status, 401)
    assert.equal(error.code, accountDeletionErrorCodes.restoreExpired)
    assert.deepEqual(error.details, {})
  })
})

test.group('DomainException.details', () => {
  test('is empty for the other domain errors', ({ assert }) => {
    assert.deepEqual(new InvalidCredentialsError().details, {})
  })
})
