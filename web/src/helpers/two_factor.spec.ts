import { expect, test } from 'vitest'
import { ApiError } from '@/api/errors'
import {
  isPasswordRefused,
  isTwoFactorChallenge,
  malformedCodeKey,
  recoveryCodesText,
  securityErrorKey,
  twoFactorCodeInput,
  twoFactorStateFromError,
} from './two_factor'

test('builds the body of an authenticator code, spaces removed', () => {
  expect(twoFactorCodeInput('code', ' 123 456 ')).toEqual({ code: '123456' })
})

test('refuses what cannot be an authenticator code', () => {
  expect(twoFactorCodeInput('code', '')).toBeNull()
  expect(twoFactorCodeInput('code', '12345')).toBeNull()
  expect(twoFactorCodeInput('code', '1234567')).toBeNull()
  expect(twoFactorCodeInput('code', '12345a')).toBeNull()
})

test('builds the body of a recovery code in its canonical form', () => {
  expect(twoFactorCodeInput('recovery', ' k7qmx4tprd ')).toEqual({ recoveryCode: 'K7QMX-4TPRD' })
  expect(twoFactorCodeInput('recovery', 'K7QMX-4TPRD')).toEqual({ recoveryCode: 'K7QMX-4TPRD' })
})

test('refuses what cannot be a recovery code', () => {
  expect(twoFactorCodeInput('recovery', '')).toBeNull()
  expect(twoFactorCodeInput('recovery', '123456')).toBeNull()
  expect(twoFactorCodeInput('recovery', 'K7QMX-4TPR0')).toBeNull()
})

test('names the message of a malformed code by what was asked', () => {
  expect(malformedCodeKey('code')).toBe('auth.twoFactor.malformedCode')
  expect(malformedCodeKey('recovery')).toBe('auth.twoFactor.malformedRecoveryCode')
})

test('tells the second-step answer of a login from a user', () => {
  expect(isTwoFactorChallenge({ twoFactorRequired: true })).toBe(true)
  expect(isTwoFactorChallenge({ data: { id: 'u1' } })).toBe(false)
  expect(isTwoFactorChallenge({ twoFactorRequired: false })).toBe(false)
  expect(isTwoFactorChallenge(null)).toBe(false)
  expect(isTwoFactorChallenge(undefined)).toBe(false)
})

test('words wrong credentials as a wrong password in the security settings', () => {
  expect(securityErrorKey('common.errors.E_INVALID_CREDENTIALS')).toBe('settings.security.wrongPassword')
  expect(securityErrorKey('common.errors.network')).toBe('common.errors.network')
  expect(securityErrorKey(null)).toBeNull()
})

test('tells a refused password from a refused code', () => {
  expect(isPasswordRefused('common.errors.E_INVALID_CREDENTIALS', {})).toBe(true)
  expect(isPasswordRefused(null, { password: { rule: 'required' } })).toBe(true)
  expect(isPasswordRefused('common.errors.E_TWO_FACTOR_INVALID_CODE', {})).toBe(false)
  expect(isPasswordRefused(null, {})).toBe(false)
})

test('writes the recovery codes one per line under a heading', () => {
  expect(recoveryCodesText(['AAAAA-BBBBB', 'CCCCC-DDDDD'], 'Recovery codes')).toBe(
    'Recovery codes\n\nAAAAA-BBBBB\nCCCCC-DDDDD\n'
  )
  expect(recoveryCodesText([], 'Recovery codes')).toBe('Recovery codes\n\n\n')
})

test('reads the state of the account from a refusal', () => {
  expect(twoFactorStateFromError(new ApiError(409, 'E_TWO_FACTOR_ALREADY_ENABLED'))).toBe(true)
  expect(twoFactorStateFromError(new ApiError(409, 'E_TWO_FACTOR_NOT_ENABLED'))).toBe(false)
  expect(twoFactorStateFromError(new ApiError(401, 'E_TWO_FACTOR_INVALID_CODE'))).toBeNull()
  expect(twoFactorStateFromError(new Error('x'))).toBeNull()
})
