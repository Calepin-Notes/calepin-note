import { generate } from 'otplib'
import type { Group } from '@japa/runner/core'
import app from '@adonisjs/core/services/app'
import { totpPeriodSeconds } from '@calepin/shared'
import Clock from '#services/clock'
import User from '#models/user'
import TotpSecretVault from '#services/totp_secret_vault'
import { DEFAULT_TEST_TOTP_SECRET } from '#database/factories/user_factory'

/** Start of a TOTP time step, far from any real time: tests never depend on the clock. */
export const TEST_EPOCH = 1_800_000_000

/** A clock the test moves by hand. */
export class FakeClock extends Clock {
  constructor(private seconds: number = TEST_EPOCH) {
    super()
  }

  override now(): number {
    return this.seconds
  }

  set(seconds: number): void {
    this.seconds = seconds
  }

  advance(seconds: number): void {
    this.seconds += seconds
  }

  /** Moves to the same offset of a later (or earlier) TOTP time step. */
  advanceSteps(steps: number): void {
    this.advance(steps * totpPeriodSeconds)
  }
}

/**
 * Replaces the application clock by a `FakeClock` for each test of the
 * group, back at `TEST_EPOCH` every time. The HTTP handlers of functional
 * tests run in the same process and see it too.
 */
export function useFakeClock(group: Group): FakeClock {
  const clock = new FakeClock()
  group.each.setup(() => {
    clock.set(TEST_EPOCH)
    app.container.swap(Clock, () => clock)
    return () => app.container.restore(Clock)
  })
  return clock
}

/** The code an authenticator app shows at `epochSeconds` for the secret. */
export function totpCodeAt(
  epochSeconds: number,
  secret: string = DEFAULT_TEST_TOTP_SECRET
): Promise<string> {
  return generate({ secret, epoch: epochSeconds })
}

/** A well-formed code that is not the right one at `epochSeconds` nor around it. */
export async function wrongTotpCodeAt(
  epochSeconds: number,
  secret: string = DEFAULT_TEST_TOTP_SECRET
): Promise<string> {
  const near = await Promise.all(
    [-1, 0, 1].map((step) => totpCodeAt(epochSeconds + step * totpPeriodSeconds, secret))
  )
  return ['000000', '111111', '222222', '333333'].find((code) => !near.includes(code))!
}

/** The two-factor columns of an account, as stored. */
export async function storedTwoFactor(userId: string) {
  const user = await User.findOrFail(userId)
  return {
    totpSecret: user.totpSecret,
    recoveryCodes: user.recoveryCodes,
    totpLastStep: user.totpLastStep,
  }
}

/** A second secret, for an account that must not share the default one. */
export const OTHER_TEST_TOTP_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'

/** Gives the account another TOTP secret, stored as the service stores it. */
export async function useTotpSecret(user: User, secret: string): Promise<void> {
  const vault = await app.container.make(TotpSecretVault)
  user.totpSecret = vault.seal(user.id, secret)
  await user.save()
}

/** The error thrown by `action`, or undefined when it resolves. */
export async function errorOf(action: () => Promise<unknown>): Promise<unknown> {
  try {
    await action()
    return undefined
  } catch (error) {
    return error
  }
}

/** The stored (encrypted) TOTP secret of an account, null while two-factor is off. */
export async function storedTotpSecret(userId: string): Promise<string | null> {
  const stored = await storedTwoFactor(userId)
  return stored.totpSecret
}

/** The last TOTP time step accepted for an account. */
export async function storedLastStep(userId: string): Promise<number | null> {
  const stored = await storedTwoFactor(userId)
  return stored.totpLastStep
}

/** The stored (hashed) recovery codes of an account; none while two-factor is off. */
export async function storedRecoveryCodes(userId: string): Promise<string[]> {
  const stored = await storedTwoFactor(userId)
  return stored.recoveryCodes ?? []
}
