import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { effectivePlan, isPlanRunning } from '#helpers/plans'

const now = DateTime.fromISO('2026-12-12T12:00:00.000Z', { zone: 'utc' })

test.group('isPlanRunning', () => {
  test('a plan without expiry never ends', ({ assert }) => {
    assert.isTrue(isPlanRunning(null, now))
  })

  test('a plan expiring later is running', ({ assert }) => {
    assert.isTrue(isPlanRunning(now.plus({ seconds: 1 }), now))
  })

  test('a plan ends at its expiry instant', ({ assert }) => {
    assert.isFalse(isPlanRunning(now, now))
    assert.isFalse(isPlanRunning(now.minus({ days: 1 }), now))
  })
})

test.group('effectivePlan', () => {
  test('keeps a paid plan until it expires', ({ assert }) => {
    const holder = { plan: 'pro', planExpiresAt: now.plus({ days: 30 }) }

    assert.equal(effectivePlan(holder, now, 'free'), 'pro')
  })

  test('falls back to the free plan once a paid plan expired', ({ assert }) => {
    const holder = { plan: 'pro', planExpiresAt: now.minus({ minutes: 1 }) }

    assert.equal(effectivePlan(holder, now, 'free'), 'free')
  })

  test('keeps a plan without expiry', ({ assert }) => {
    assert.equal(effectivePlan({ plan: 'pro', planExpiresAt: null }, now, 'free'), 'pro')
  })

  test('the free plan stays free, even with a past expiry', ({ assert }) => {
    const holder = { plan: 'free', planExpiresAt: now.minus({ days: 1 }) }

    assert.equal(effectivePlan(holder, now, 'free'), 'free')
  })
})
