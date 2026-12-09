import { test } from '@japa/runner'
import { canWrite, tokenAbility } from '#helpers/access_tokens'

test.group('helpers / access_tokens', () => {
  test('reads the ability of a token', ({ assert }) => {
    assert.equal(tokenAbility(['read']), 'read')
    assert.equal(tokenAbility(['read_write']), 'read_write')
  })

  test('treats unknown or missing abilities as read only', ({ assert }) => {
    assert.equal(tokenAbility([]), 'read')
    assert.equal(tokenAbility(['*']), 'read')
    assert.isFalse(canWrite(['admin']))
  })

  test('lets read_write tokens write', ({ assert }) => {
    assert.isTrue(canWrite(['read_write']))
    assert.isFalse(canWrite(['read']))
  })
})
