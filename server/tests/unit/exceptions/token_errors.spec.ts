import { test } from '@japa/runner'
import { tokenErrorCodes } from '@calepin/shared'
import { AccessTokenLimitReachedError } from '#exceptions/token_errors'

test.group('Access token errors', () => {
  test('the token cap is a 403 with its code', ({ assert }) => {
    const error = new AccessTokenLimitReachedError()

    assert.equal(error.status, 403)
    assert.equal(error.code, tokenErrorCodes.tokenLimitReached)
  })
})
