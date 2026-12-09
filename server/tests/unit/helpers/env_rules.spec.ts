import { test } from '@japa/runner'
import { optionalPositiveInteger } from '#helpers/env_rules'

test.group('helpers / env rules', () => {
  test('parses a whole number of at least 1', ({ assert }) => {
    assert.equal(optionalPositiveInteger('LIMIT', '1'), 1)
    assert.equal(optionalPositiveInteger('LIMIT', '250'), 250)
  })

  test('leaves a missing or empty value undefined', ({ assert }) => {
    assert.isUndefined(optionalPositiveInteger('LIMIT'))
    assert.isUndefined(optionalPositiveInteger('LIMIT', ''))
  })

  test('rejects zero and negative values', ({ assert }) => {
    assert.throws(
      () => optionalPositiveInteger('LIMIT', '0'),
      /"LIMIT" env variable must be a whole number/
    )
    assert.throws(() => optionalPositiveInteger('LIMIT', '-5'), /at least 1/)
  })

  test('rejects fractions and text', ({ assert }) => {
    assert.throws(() => optionalPositiveInteger('LIMIT', '2.5'), /at least 1/)
    assert.throws(() => optionalPositiveInteger('LIMIT', 'ten'), /at least 1/)
  })
})
