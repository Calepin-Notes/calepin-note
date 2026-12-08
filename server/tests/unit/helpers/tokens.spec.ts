import { test } from '@japa/runner'
import { generateToken, hashToken } from '#helpers/tokens'

test.group('helpers / tokens', () => {
  test('generates distinct url-safe tokens', ({ assert }) => {
    const first = generateToken()
    const second = generateToken()
    assert.notEqual(first, second)
    assert.match(first, /^[A-Za-z0-9_-]{43}$/)
  })

  test('hashes a token deterministically as hex sha256', ({ assert }) => {
    assert.equal(hashToken('abc'), hashToken('abc'))
    assert.match(hashToken('abc'), /^[0-9a-f]{64}$/)
    assert.notEqual(hashToken('abc'), hashToken('abd'))
  })
})
