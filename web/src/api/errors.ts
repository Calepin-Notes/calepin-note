import type { ApiErrorBody, ApiValidationErrorBody } from '@calepin/shared'

export interface FieldError {
  rule: string
  message: string
}

/**
 * Error raised by the API client. `status` 0 means the network failed.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields: Record<string, FieldError> = {},
    /** Fields of the error body beyond `code` and `message` (a purge date…). */
    readonly details: Record<string, unknown> = {},
    /** Wait a 429 asks for (`Retry-After`, bounded), in ms; null when it says nothing. */
    readonly retryAfterMs: number | null = null
  ) {
    super(code)
  }

  get isNetworkError(): boolean {
    return this.status === 0
  }
}

function isValidationBody(body: unknown): body is ApiValidationErrorBody {
  return typeof body === 'object' && body !== null && Array.isArray((body as ApiValidationErrorBody).errors)
}

function isErrorBody(body: unknown): body is ApiErrorBody {
  return typeof body === 'object' && body !== null && typeof (body as ApiErrorBody).code === 'string'
}

/**
 * Turns an HTTP error response body into an ApiError; `retryAfterMs` is the
 * wait its headers ask for, if any.
 */
export function toApiError(status: number, body: unknown, retryAfterMs: number | null = null): ApiError {
  if (isValidationBody(body)) {
    const fields = Object.fromEntries(
      body.errors.map((error) => [error.field, { rule: error.rule, message: error.message }])
    )
    return new ApiError(status, 'E_VALIDATION_ERROR', fields)
  }
  if (isErrorBody(body)) {
    const details = Object.fromEntries(
      Object.entries(body).filter(([key]) => key !== 'code' && key !== 'message')
    )
    return new ApiError(status, body.code, {}, details, retryAfterMs)
  }
  return new ApiError(status, 'E_UNKNOWN', {}, {}, retryAfterMs)
}

const knownCodes = new Set([
  'E_INVALID_CREDENTIALS',
  'E_REGISTRATION_CLOSED',
  'E_INVALID_TOKEN',
  'E_EMAIL_TAKEN',
  'E_EMAIL_UNCHANGED',
  'E_WRONG_PASSWORD',
  'E_TOO_MANY_REQUESTS',
  'E_BAD_CSRF_TOKEN',
  'E_ALREADY_SIGNED_IN',
  'E_TOKEN_NAME_TAKEN',
  'E_TOKEN_NOT_FOUND',
  'E_TOKEN_LIMIT_REACHED',
  'E_PLAN_MCP_NOT_INCLUDED',
  'E_TWO_FACTOR_INVALID_CODE',
  'E_TWO_FACTOR_CHALLENGE_EXPIRED',
  'E_TWO_FACTOR_ALREADY_ENABLED',
  'E_TWO_FACTOR_NOT_ENABLED',
  'E_TWO_FACTOR_SETUP_EXPIRED',
  'E_ACCOUNT_PENDING_DELETION',
  'E_ACCOUNT_RESTORE_EXPIRED',
])

/**
 * i18n key of the message to show for an error.
 */
export function errorMessageKey(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'common.errors.unknown'
  }
  if (error.isNetworkError) {
    return 'common.errors.network'
  }
  return knownCodes.has(error.code) ? `common.errors.${error.code}` : 'common.errors.unknown'
}
