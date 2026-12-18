import { test } from '@japa/runner'
import { retentionDays } from '#helpers/nightly_jobs'

test.group('retentionDays', () => {
  test('keeps a whole number of days, 1 or more', ({ assert }) => {
    assert.equal(retentionDays(1), 1)
    assert.equal(retentionDays(30), 30)
  })

  test('throws for anything else', ({ assert }) => {
    for (const days of [0, -1, 1.5, Number.NaN, '30', undefined, null]) {
      assert.throws(() => retentionDays(days), /whole number of days/)
    }
  })
})
