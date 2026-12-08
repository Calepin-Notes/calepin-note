import { test } from '@japa/runner'
import { matchesExpectedUser } from '#helpers/expected_user'

const userId = '0190a000-0000-7000-8000-00000000abcd'

test.group('helpers / expected_user', () => {
  test('matches the same id, whatever its case or surrounding spaces', ({ assert }) => {
    assert.isTrue(matchesExpectedUser(userId, userId))
    assert.isTrue(matchesExpectedUser(` ${userId.toUpperCase()} `, userId))
  })

  test('refuses a missing, empty or different id', ({ assert }) => {
    assert.isFalse(matchesExpectedUser(undefined, userId))
    assert.isFalse(matchesExpectedUser('', userId))
    assert.isFalse(matchesExpectedUser('0190a000-0000-7000-8000-00000000ffff', userId))
  })
})
