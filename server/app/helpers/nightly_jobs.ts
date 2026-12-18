import type { JobOptions } from '@adonisjs/queue/types'

/**
 * Options of the nightly jobs (purges, backup). No retry: they are idempotent and the
 * next day's run picks up what one missed. Failed runs stay 30 days in
 * `queue_jobs` so an operator can see them.
 */
export const nightlyJobOptions: JobOptions = {
  maxRetries: 0,
  removeOnFail: { age: '30d' },
}

/** A retention window from a job payload: a whole number of days, 1 or more. */
export function retentionDays(days: unknown): number {
  if (typeof days !== 'number' || !Number.isInteger(days) || days < 1) {
    throw new Error('The retention window must be a whole number of days, 1 or more')
  }
  return days
}
