import { test } from '@japa/runner'
import { normalizeEmail } from '#helpers/email'

test.group('helpers / email', () => {
  test('trims and lowercases an address', ({ assert }) => {
    assert.equal(normalizeEmail('  Alice@Example.TEST '), 'alice@example.test')
  })
})
