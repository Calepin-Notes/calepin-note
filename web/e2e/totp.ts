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
 * The current code of `secret`. The server takes each 30 s code once: when
 * this secret's current code was already given here, waits for the next
 * one, as a person would.
 */
export async function freshTotpCode(secret: string): Promise<string> {
  const used = lastUsedStep.get(secret)
  if (used !== undefined && stepAt(Date.now()) <= used) {
    const nextStepAt = (used + 1) * totpPeriodSeconds * 1000
    await new Promise((resolve) => setTimeout(resolve, nextStepAt - Date.now() + 250))
  }
  const step = stepAt(Date.now())
  lastUsedStep.set(secret, step)
  return codeAtStep(secret, step)
}

/** Six digits that are not a code of `secret` now, nor in the steps around. */
export async function wrongTotpCode(secret: string): Promise<string> {
  const now = stepAt(Date.now())
  const near = await Promise.all([-2, -1, 0, 1, 2].map((offset) => codeAtStep(secret, now + offset)))
  const candidates = Array.from({ length: near.length + 1 }, (_, index) => String(index).repeat(totpDigits))
  return candidates.find((candidate) => !near.includes(candidate)) ?? ''
}
