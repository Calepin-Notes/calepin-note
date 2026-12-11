/**
 * Server-side settings of two-factor authentication (SPEC §8.8). The
 * public ones (digits, period, recovery code shape, challenge lifetime)
 * live in `@calepin/shared`.
 */

/** Steps of clock drift accepted on each side of the current one (RFC 6238 §5.2). */
export const totpDriftSteps = 1

/** Minutes a secret shown by `setup` waits for its `confirm`. */
export const twoFactorSetupMinutes = 15

/** Session keys of the pending enrolment and of the pending sign-in. */
export const twoFactorSessionKeys = {
  setup: 'two_factor.setup',
  signIn: 'two_factor.sign_in',
} as const

/**
 * Wrong codes or passwords accepted before a block of `blockFor`.
 * `perAccount`: the account routes (signed-in session). Second step of
 * the sign-in: `signInPerAccountAndIp` for one address on one account,
 * and `signInPerAccount` for the account, all addresses together.
 */
export const twoFactorAttempts = {
  perAccount: 5,
  signInPerAccountAndIp: 5,
  signInPerAccount: 10,
  window: '20 minutes',
  blockFor: '20 minutes',
} as const

/** What `node ace two-factor:disable` found. */
export const operatorDisableOutcomes = ['disabled', 'not_enabled', 'unknown_account'] as const
export type OperatorDisableOutcome = (typeof operatorDisableOutcomes)[number]
