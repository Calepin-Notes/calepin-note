import { test } from '@japa/runner'
import { isVerificationExempt, parseExemptEmails } from '#helpers/verification_exempt'

test.group('verification exempt addresses', () => {
  test('exempts nobody when the variable is unset or empty', ({ assert }) => {
    assert.deepEqual(parseExemptEmails(undefined), [])
    assert.deepEqual(parseExemptEmails(''), [])
    assert.deepEqual(parseExemptEmails(' , ,'), [])
    assert.isFalse(isVerificationExempt('alice@example.test', undefined))
    assert.isFalse(isVerificationExempt('', ''))
  })

  test('reads a comma-separated list, trimmed and lowercased', ({ assert }) => {
    assert.deepEqual(parseExemptEmails(' Alice@Example.test ,bob@example.test,'), [
      'alice@example.test',
      'bob@example.test',
    ])
  })

  test('matches an address whatever its case and surrounding spaces', ({ assert }) => {
    const raw = 'alice@example.test, bob@example.test'

    assert.isTrue(isVerificationExempt('ALICE@example.test ', raw))
    assert.isTrue(isVerificationExempt('bob@example.test', raw))
  })

  test('matches whole addresses only', ({ assert }) => {
    const raw = 'alice@example.test'

    assert.isFalse(isVerificationExempt('malice@example.test', raw))
    assert.isFalse(isVerificationExempt('alice@example.test.evil', raw))
    assert.isFalse(isVerificationExempt('carol@example.test', raw))
  })
})
