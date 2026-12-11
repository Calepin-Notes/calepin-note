import { inject } from '@adonisjs/core'
import { generateSecret, generateURI, verify } from 'otplib'
import { brand } from '@calepin/shared/brand'
import { isTotpCode, totpDigits, totpPeriodSeconds } from '@calepin/shared'
import Clock from '#services/clock'
import { totpDriftSteps } from '#constants/two_factor'
import { hasUnusedTotpStep, totpStepAt } from '#helpers/two_factor'
import type { TotpCheckOptions } from '#types/two_factor'

/**
 * TOTP codes (RFC 6238: SHA-1, 6 digits, 30 s), computed by `otplib`.
 */
@inject()
export default class TotpService {
  constructor(private clock: Clock) {}

  /** A new Base32 secret (160 bits) from the system CSPRNG. */
  generateSecret(): string {
    return generateSecret()
  }

  /** The `otpauth://totp/…` URI an authenticator app scans to add the account. */
  otpauthUrl(accountEmail: string, secret: string): string {
    return generateURI({
      issuer: brand.name,
      label: accountEmail,
      secret,
      algorithm: 'sha1',
      digits: totpDigits,
      period: totpPeriodSeconds,
    })
  }

  /**
   * Checks a code against the secret at the current time, one step of
   * clock drift allowed on each side. Answers the time step the code
   * belongs to, or null when it is wrong, too old, or not later than
   * `afterStep` (a code is accepted once).
   */
  async check(
    secret: string,
    code: string,
    options: TotpCheckOptions = {}
  ): Promise<number | null> {
    const now = this.clock.now()
    // otplib throws when `afterTimeStep` is beyond the window (clock set back).
    const canMatch = hasUnusedTotpStep(options.afterStep, totpStepAt(now), totpDriftSteps)
    if (!isTotpCode(code) || !canMatch) {
      return null
    }
    const result = await verify({
      secret,
      token: code,
      algorithm: 'sha1',
      digits: totpDigits,
      period: totpPeriodSeconds,
      epoch: now,
      epochTolerance: totpDriftSteps * totpPeriodSeconds,
      afterTimeStep: options.afterStep ?? undefined,
    })
    // The result type also covers HOTP, which has no time step.
    return result.valid && 'timeStep' in result ? result.timeStep : null
  }
}
