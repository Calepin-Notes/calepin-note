import { generate } from 'otplib'
import { totpDigits, totpPeriodSeconds } from '@calepin/shared'

/**
 * Codes of an authenticator app, computed for real from the secret the
 * settings show (RFC 6238, like the app on a phone would).
 */
const lastUsedStep = new Map<string, number>()

const stepAt = (ms: number) => Math.floor(ms / 1000 / totpPeriodSeconds)

function codeAtStep(secret: string, step: number): Promise<string> {
  return generate({
    secret,
    epoch: step * totpPeriodSeconds,
    algorithm: 'sha1',
    digits: totpDigits,
    period: totpPeriodSeconds,
  })
}

/**
 * Time steps the server accepts on each side of the current one (clock
 * drift, `totpDriftSteps` on the server).
 */
const acceptedDriftSteps = 1

/**
 * A code of `secret` the server accepts now. It takes each time step once:
 * when this secret's current step was already given here, the next one is
 * used, as an authenticator a little ahead of the server's clock would
 * show it. Beyond the accepted drift, waits for time to catch up. A code
 * the server will refuse for another reason (`spent: false`) leaves its
 * step to the next call.
 */
export async function freshTotpCode(secret: string, { spent = true } = {}): Promise<string> {
  const used = lastUsedStep.get(secret) ?? -1
  const step = Math.max(stepAt(Date.now()), used + 1)
  const acceptedFrom = (step - acceptedDriftSteps) * totpPeriodSeconds * 1000
  if (acceptedFrom > Date.now()) {
    await new Promise((resolve) => setTimeout(resolve, acceptedFrom - Date.now() + 250))
  }
  if (spent) lastUsedStep.set(secret, step)
  return codeAtStep(secret, step)
}

/** Six digits that are not a code of `secret` now, nor in the steps around. */
export async function wrongTotpCode(secret: string): Promise<string> {
  const now = stepAt(Date.now())
  const near = await Promise.all([-2, -1, 0, 1, 2].map((offset) => codeAtStep(secret, now + offset)))
  const candidates = Array.from({ length: near.length + 1 }, (_, index) => String(index).repeat(totpDigits))
  return candidates.find((candidate) => !near.includes(candidate)) ?? ''
}
