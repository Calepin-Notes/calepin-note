/**
 * Two-factor authentication contract (SPEC §5 `users.totp_secret`,
 * `users.recovery_codes`; §8.8): TOTP codes from an authenticator app, with
 * single-use recovery codes. The secret and the recovery codes are shown
 * once, at enrolment, and never leave the server afterwards.
 */

/** Digits of a TOTP code. */
export const totpDigits = 6
/** Seconds a TOTP code is valid for. */
export const totpPeriodSeconds = 30
/** Shape of a TOTP code as typed (spaces are removed before it is sent). */
export const totpCodePattern = /^\d{6}$/

/** Recovery codes given at enrolment and at each regeneration. */
export const recoveryCodeCount = 10
/**
 * Shape of a recovery code: two groups of five characters, without the
 * look-alike characters (0, O, 1, I, L), e.g. `K7QMX-4TPRD`.
 */
export const recoveryCodePattern = /^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/

/** A typed TOTP code without its spaces. */
export function normalizeTotpCode(input: string): string {
  return input.replace(/\s+/g, '')
}

/** A typed recovery code in its canonical form (upper case, one dash). */
export function normalizeRecoveryCode(input: string): string {
  const compact = input.replace(/[\s-]+/g, '').toUpperCase()
  return compact.length === 10 ? `${compact.slice(0, 5)}-${compact.slice(5)}` : compact
}

export function isTotpCode(value: unknown): value is string {
  return typeof value === 'string' && totpCodePattern.test(value)
}

export function isRecoveryCode(value: unknown): value is string {
  return typeof value === 'string' && recoveryCodePattern.test(value)
}

/**
 * Answer of `POST /api/auth/login` (HTTP 202) when the account has
 * two-factor authentication: the password was right, no session is open
 * yet, and `POST /api/auth/two-factor` must follow within
 * `twoFactorChallengeMinutes`. Without two-factor authentication the login
 * answers the user as before (HTTP 200).
 */
export interface TwoFactorChallengeResponse {
  twoFactorRequired: true
}

/** Minutes the second step may take after the password was accepted. */
export const twoFactorChallengeMinutes = 10

/**
 * Body of `POST /api/auth/two-factor` (second step of the sign-in) and of
 * the account routes that ask for a code: a TOTP code or a recovery code,
 * exactly one of them.
 */
export interface TwoFactorCodeInput {
  code?: string
  recoveryCode?: string
}

/** Body of `POST /api/account/two-factor/setup`. */
export interface TwoFactorSetupInput {
  password: string
}

/**
 * Answer of `POST /api/account/two-factor/setup`: the secret to scan or
 * type. Nothing is enabled until `POST /api/account/two-factor/confirm`.
 */
export interface TwoFactorSetupResponse {
  /** Base32 secret, for manual entry. */
  secret: string
  /** `otpauth://totp/...` URI, drawn as a QR code by the client. */
  otpauthUrl: string
}

/** Body of `POST /api/account/two-factor/confirm`: a code from the app just set up. */
export interface TwoFactorConfirmInput {
  code: string
}

/**
 * Answer of `confirm` and of `POST /api/account/two-factor/recovery-codes`:
 * the new recovery codes, shown this one time.
 */
export interface RecoveryCodesResponse {
  recoveryCodes: string[]
}

/**
 * Body of `POST /api/account/two-factor/recovery-codes` (new codes, the old
 * ones stop working) and of `DELETE /api/account/two-factor` (turn it off).
 */
export interface TwoFactorProtectedInput extends TwoFactorCodeInput {
  password: string
}

/** Error codes of the two-factor API (`{ message, code }` bodies). */
export const twoFactorErrorCodes = {
  /** HTTP 401: wrong, expired or already used code. */
  invalidCode: 'E_TWO_FACTOR_INVALID_CODE',
  /** HTTP 401: no pending sign-in (never started, or older than `twoFactorChallengeMinutes`). */
  challengeExpired: 'E_TWO_FACTOR_CHALLENGE_EXPIRED',
  /** HTTP 409: setup or confirm on an account where it is already on. */
  alreadyEnabled: 'E_TWO_FACTOR_ALREADY_ENABLED',
  /** HTTP 409: an account action (new recovery codes, turning it off) while it is off. */
  notEnabled: 'E_TWO_FACTOR_NOT_ENABLED',
  /** HTTP 409: confirm without a pending setup, or once it expired: start the setup again. */
  setupExpired: 'E_TWO_FACTOR_SETUP_EXPIRED',
} as const
export type TwoFactorErrorCode = (typeof twoFactorErrorCodes)[keyof typeof twoFactorErrorCodes]
