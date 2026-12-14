import { DateTime } from 'luxon'
import { accountDeletionGraceDays, accountRestoreMinutes } from '@calepin/shared'
import type { PendingRestore } from '#types/account_deletion'

/** When an account deleted at `deletedAt` is purged. */
export function purgeDateOf(deletedAt: DateTime): DateTime {
  return deletedAt.plus({ days: accountDeletionGraceDays })
}

/** Accounts deleted at or before this moment are due for their purge at `now`. */
export function purgeCutoff(now: DateTime): DateTime {
  return now.minus({ days: accountDeletionGraceDays })
}

/**
 * Whether an account may use the app: one waiting for its purge (any
 * `deletedAt`) is refused by every guard, whatever session or token it
 * still holds.
 */
export function isActiveAccount(user: { deletedAt: DateTime | null }): boolean {
  return user.deletedAt === null
}

/**
 * Whether a sign-in of a pending account made at `startedAt` may still
 * cancel the deletion at `now` (both Unix seconds). A start in the future
 * is not trusted.
 */
export function isRestoreFresh(startedAt: number, now: number): boolean {
  const age = now - startedAt
  return age >= 0 && age <= accountRestoreMinutes * 60
}

/** The pending restore read back from the session, or null when absent or malformed. */
export function parsePendingRestore(value: unknown): PendingRestore | null {
  if (typeof value !== 'object' || value === null) return null
  const { userId, startedAt } = value as Record<string, unknown>
  if (typeof userId !== 'string' || typeof startedAt !== 'number') return null
  return { userId, startedAt }
}

/**
 * The purge date as written in the e-mail: long date in the user's
 * language and time zone (UTC when the zone is unknown).
 */
export function formatPurgeDate(purgeAt: DateTime, locale: string, timeZone: string): string {
  const zoned = purgeAt.setZone(timeZone)
  return (zoned.isValid ? zoned : purgeAt.toUTC())
    .setLocale(locale)
    .toLocaleString(DateTime.DATE_FULL)
}
