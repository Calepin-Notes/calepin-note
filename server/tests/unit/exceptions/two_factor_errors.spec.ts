import { test } from '@japa/runner'
import { InvalidCredentialsError } from '#exceptions/auth_errors'
import {
  InvalidTwoFactorCodeError,
  isWrongSecretError,
  TwoFactorAlreadyEnabledError,
  TwoFactorChallengeExpiredError,
  TwoFactorNotEnabledError,
} from '#exceptions/two_factor_errors'

test.group('isWrongSecretError', () => {
  test('is true for a wrong code and a wrong password', ({ assert }) => {
    assert.isTrue(isWrongSecretError(new InvalidTwoFactorCodeError()))
    assert.isTrue(isWrongSecretError(new InvalidCredentialsError()))
  })

  test('is false for state errors and unknown errors', ({ assert }) => {
    assert.isFalse(isWrongSecretError(new TwoFactorAlreadyEnabledError()))
    assert.isFalse(isWrongSecretError(new TwoFactorNotEnabledError()))
    assert.isFalse(isWrongSecretError(new TwoFactorChallengeExpiredError()))
    assert.isFalse(isWrongSecretError(new Error('database down')))
    assert.isFalse(isWrongSecretError(undefined))
  })
})
