import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { accountRestoreMinutes } from '@calepin/shared'
import {
  formatPurgeDate,
  isActiveAccount,
  isRestoreFresh,
  parsePendingRestore,
  purgeCutoff,
  purgeDateOf,
} from '#helpers/account_deletion'

const deletedAt = DateTime.fromISO('2026-12-12T10:00:00.000Z', { zone: 'utc' })

test.group('purgeDateOf / purgeCutoff', () => {
  test('purges 30 days after the deletion', ({ assert }) => {
    assert.equal(purgeDateOf(deletedAt).toISO(), '2027-01-11T10:00:00.000Z')
  })

  test('the cutoff is 30 days before now', ({ assert }) => {
    const now = DateTime.fromISO('2027-01-11T10:00:00.000Z', { zone: 'utc' })

    assert.equal(purgeCutoff(now).toISO(), deletedAt.toISO())
  })
})

test.group('isActiveAccount', () => {
  test('is true without a deletion date and false with one', ({ assert }) => {
    assert.isTrue(isActiveAccount({ deletedAt: null }))
    assert.isFalse(isActiveAccount({ deletedAt }))
  })
})

test.group('isRestoreFresh', () => {
  test('accepts a sign-in within the window, its end included', ({ assert }) => {
    assert.isTrue(isRestoreFresh(1000, 1000))
    assert.isTrue(isRestoreFresh(1000, 1000 + accountRestoreMinutes * 60))
  })

  test('refuses a sign-in older than the window or in the future', ({ assert }) => {
    assert.isFalse(isRestoreFresh(1000, 1001 + accountRestoreMinutes * 60))
    assert.isFalse(isRestoreFresh(1000, 999))
  })
})

test.group('parsePendingRestore', () => {
  test('reads a well-formed entry', ({ assert }) => {
    assert.deepEqual(parsePendingRestore({ userId: 'u', startedAt: 5 }), {
      userId: 'u',
      startedAt: 5,
    })
  })

  test('answers null for a missing or malformed entry', ({ assert }) => {
    assert.isNull(parsePendingRestore(undefined))
    assert.isNull(parsePendingRestore('u'))
    assert.isNull(parsePendingRestore({ userId: 1, startedAt: 5 }))
    assert.isNull(parsePendingRestore({ userId: 'u', startedAt: '5' }))
  })
})

test.group('formatPurgeDate', () => {
  test('writes a long date in the language and time zone of the user', ({ assert }) => {
    const purgeAt = DateTime.fromISO('2027-01-11T23:30:00.000Z')

    assert.equal(formatPurgeDate(purgeAt, 'fr', 'Europe/Paris'), '12 janvier 2027')
    assert.equal(formatPurgeDate(purgeAt, 'en', 'America/New_York'), 'January 11, 2027')
  })

  test('falls back to UTC for an unknown time zone', ({ assert }) => {
    const purgeAt = DateTime.fromISO('2027-01-11T23:30:00.000Z')

    assert.equal(formatPurgeDate(purgeAt, 'en', 'Not/AZone'), 'January 11, 2027')
  })
})
