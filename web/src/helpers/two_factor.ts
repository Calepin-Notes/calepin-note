import {
  isRecoveryCode,
  isTotpCode,
  normalizeRecoveryCode,
  normalizeTotpCode,
  twoFactorErrorCodes,
  type TwoFactorChallengeResponse,
  type TwoFactorCodeInput,
} from '@calepin/shared'
import { ApiError } from '@/api/errors'

/** What the code field takes: a code of the authenticator app, or a recovery code. */
export type TwoFactorCodeMode = 'code' | 'recovery'

/**
 * Body of a request from what was typed, or `null` when it cannot be a code
 * (asked again without bothering the server, whose attempts are counted).
 */
export function twoFactorCodeInput(mode: TwoFactorCodeMode, text: string): TwoFactorCodeInput | null {
  if (mode === 'code') {
    const code = normalizeTotpCode(text)
    return isTotpCode(code) ? { code } : null
  }
  const recoveryCode = normalizeRecoveryCode(text)
  return isRecoveryCode(recoveryCode) ? { recoveryCode } : null
}

/** i18n key of the message for something typed that cannot be a code. */
export function malformedCodeKey(mode: TwoFactorCodeMode): string {
  return mode === 'code' ? 'auth.twoFactor.malformedCode' : 'auth.twoFactor.malformedRecoveryCode'
}

/** Whether a login answer asks for the second step (HTTP 202) instead of giving the user. */
export function isTwoFactorChallenge(answer: unknown): answer is TwoFactorChallengeResponse {
  return (
    typeof answer === 'object' &&
    answer !== null &&
    (answer as Partial<TwoFactorChallengeResponse>).twoFactorRequired === true
  )
}

/**
 * Message key of an error of the account's security actions: there, wrong
 * credentials can only be the password (the sign-in wording names the e-mail).
 */
export function securityErrorKey(errorKey: string | null): string | null {
  return errorKey === 'common.errors.E_INVALID_CREDENTIALS' ? 'settings.security.wrongPassword' : errorKey
}

/** Whether a refused form (password and code) must ask for the password again, rather than for the code. */
export function isPasswordRefused(errorKey: string | null, fieldErrors: Record<string, unknown>): boolean {
  return errorKey === 'common.errors.E_INVALID_CREDENTIALS' || 'password' in fieldErrors
}

/** Content of the downloaded text file: a heading, then one recovery code per line. */
export function recoveryCodesText(codes: readonly string[], heading: string): string {
  return `${heading}\n\n${codes.join('\n')}\n`
}

/**
 * What a refusal says about the account: two-factor authentication is on
 * (`true`), off (`false`), or nothing (`null`). The profile shown may be
 * behind the server (changed on another device).
 */
export function twoFactorStateFromError(error: unknown): boolean | null {
  if (!(error instanceof ApiError)) return null
  if (error.code === twoFactorErrorCodes.alreadyEnabled) return true
  if (error.code === twoFactorErrorCodes.notEnabled) return false
  return null
}
