import { randomInt } from 'node:crypto'
import { recoveryCodeCount, totpPeriodSeconds, twoFactorChallengeMinutes } from '@calepin/shared'
import { twoFactorSetupMinutes } from '#constants/two_factor'
import type { PendingSetup, PendingSignIn } from '#types/two_factor'

/** Letters and digits of a recovery code: no look-alikes (0, O, 1, I, L). */
export const recoveryCodeAlphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

const recoveryCodeGroupLength = 5

/** Picks an index below `max`; `crypto.randomInt` (CSPRNG, unbiased) by default. */
export type RandomIndex = (max: number) => number

function recoveryCodeGroup(pick: RandomIndex): string {
  return Array.from(
    { length: recoveryCodeGroupLength },
    () => recoveryCodeAlphabet[pick(recoveryCodeAlphabet.length)]
  ).join('')
}

/**
 * A new recovery code in its canonical form (`K7QMX-4TPRD`): about 49 bits
 * drawn from the system CSPRNG.
 */
export function generateRecoveryCode(pick: RandomIndex = randomInt): string {
  return `${recoveryCodeGroup(pick)}-${recoveryCodeGroup(pick)}`
}

/** A fresh set of distinct recovery codes. */
export function generateRecoveryCodes(
  count: number = recoveryCodeCount,
  pick: RandomIndex = randomInt
): string[] {
  const codes = new Set<string>()
  while (codes.size < count) {
    codes.add(generateRecoveryCode(pick))
  }
  return [...codes]
}

/**
 * Whether a sign-in whose password was accepted at `startedAt` may still
 * take its second step at `now` (both Unix seconds). A start in the future
 * is not trusted.
 */
export function isChallengeFresh(startedAt: number, now: number): boolean {
  return isWithinMinutes(startedAt, now, twoFactorChallengeMinutes)
}

/**
 * Whether an enrolment whose secret was shown at `startedAt` may still be
 * confirmed at `now` (both Unix seconds).
 */
export function isSetupFresh(startedAt: number, now: number): boolean {
  return isWithinMinutes(startedAt, now, twoFactorSetupMinutes)
}

function isWithinMinutes(startedAt: number, now: number, minutes: number): boolean {
  const age = now - startedAt
  return age >= 0 && age <= minutes * 60
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** The pending sign-in read back from the session, or null when it is absent or malformed. */
export function parsePendingSignIn(value: unknown): PendingSignIn | null {
  if (!isRecord(value)) return null
  const { userId, startedAt } = value
  if (typeof userId !== 'string' || typeof startedAt !== 'number') return null
  return { userId, startedAt }
}

/** The pending enrolment read back from the session, or null when it is absent or malformed. */
export function parsePendingSetup(value: unknown): PendingSetup | null {
  if (!isRecord(value)) return null
  const { userId, encryptedSecret, startedAt } = value
  const isWellFormed =
    typeof userId === 'string' &&
    typeof encryptedSecret === 'string' &&
    typeof startedAt === 'number'
  return isWellFormed ? { userId, encryptedSecret, startedAt } : null
}

/**
 * Purpose binding an encrypted TOTP secret to its account: a ciphertext
 * copied to another row does not decrypt there.
 */
export function totpSecretPurpose(userId: string): string {
  return `users.totp_secret:${userId}`
}

/** RFC 6238 time step holding the Unix time `epochSeconds`. */
export function totpStepAt(epochSeconds: number): number {
  return Math.floor(epochSeconds / totpPeriodSeconds)
}

/**
 * Whether a TOTP code may still be accepted at step `currentStep` once the
 * step `lastStep` was used: every step up to `lastStep` is spent, and
 * `driftSteps` bounds how far ahead a code may be.
 */
export function hasUnusedTotpStep(
  lastStep: number | null | undefined,
  currentStep: number,
  driftSteps: number
): boolean {
  return lastStep === null || lastStep === undefined || lastStep < currentStep + driftSteps
}
