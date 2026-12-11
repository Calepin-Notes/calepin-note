/**
 * Request and response contracts of the authentication API (SPEC §9).
 */
import type { ThemeFamily } from './brand.js'
import type { Locale } from './entities.js'

export const passwordRules = { minLength: 10, maxLength: 128 } as const

export interface RegisterInput {
  email: string
  password: string
  locale?: Locale
}

export interface LoginInput {
  email: string
  password: string
}

export interface VerifyEmailInput {
  token: string
}

export interface ForgotPasswordInput {
  email: string
}

export interface ResetPasswordInput {
  token: string
  password: string
}

/**
 * Body of `PATCH /api/account`: only the fields given change. The SPA
 * records the browser's time zone (IANA name), the color theme chosen
 * (SPEC §8.9) and, once, that the theme step of the first entry was shown
 * or skipped. E-mail, password and language come with the account settings
 * (phase 13).
 */
export interface UpdateAccountInput {
  timeZone?: string
  theme?: ThemeFamily
  /** Only ever set: the step is shown once per account. */
  themeStepSeen?: true
  /**
   * Only ever set: the first-launch assistant (SPEC §8.9) was finished or
   * skipped, and does not open by itself again on any device.
   */
  onboardingCompleted?: true
}

/** Error payload returned by the API for expected (domain) errors. */
export interface ApiErrorBody {
  message: string
  code: string
}

/** Validation errors (HTTP 422) as returned by VineJS. */
export interface ApiValidationErrorBody {
  errors: Array<{ field: string; message: string; rule: string }>
}

export const authErrorCodes = {
  invalidCredentials: 'E_INVALID_CREDENTIALS',
  registrationClosed: 'E_REGISTRATION_CLOSED',
  invalidToken: 'E_INVALID_TOKEN',
  tooManyRequests: 'E_TOO_MANY_REQUESTS',
  emailTaken: 'E_EMAIL_TAKEN',
} as const
export type AuthErrorCode = (typeof authErrorCodes)[keyof typeof authErrorCodes]
