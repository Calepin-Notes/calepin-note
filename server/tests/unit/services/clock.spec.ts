import { test } from '@japa/runner'
import Clock from '#services/clock'

test.group('Clock', () => {
  test('tells the current Unix time in whole seconds', ({ assert }) => {
    const before = Math.floor(Date.now() / 1000)

    const now = new Clock().now()

    assert.isTrue(Number.isInteger(now))
    assert.isAtLeast(now, before)
    assert.isAtMost(now, Math.floor(Date.now() / 1000))
  })
})
