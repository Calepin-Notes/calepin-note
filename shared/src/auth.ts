/**
 * Request and response contracts of the authentication API (SPEC §9).
 */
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
 * Body of `PATCH /api/account`. Phase 7 only takes the time zone (IANA
 * name), recorded by the SPA from the browser; e-mail, password and
 * language come with the account settings (phase 13).
 */
export interface UpdateAccountInput {
  timeZone: string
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
