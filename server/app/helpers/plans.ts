import type { DateTime } from 'luxon'

/**
 * Whether a plan with this expiry is still running at `now`. A null expiry
 * never ends (the free plan, or a paid plan renewed by the billing module).
 */
export function isPlanRunning(expiresAt: DateTime | null, now: DateTime): boolean {
  return expiresAt === null || expiresAt > now
}

/**
 * The plan that applies to an account at `now`: its own plan, or `fallback`
 * (the free plan) once that plan has expired.
 */
export function effectivePlan<P extends string>(
  holder: { plan: P; planExpiresAt: DateTime | null },
  now: DateTime,
  fallback: P
): P {
  return isPlanRunning(holder.planExpiresAt, now) ? holder.plan : fallback
}
