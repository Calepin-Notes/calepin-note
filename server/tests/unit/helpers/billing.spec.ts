import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { failedPaymentGraceDays, renewalMarginDays } from '#constants/billing'
import { blocksCheckout, isRunning, latestPaidUntil, paidUntil } from '#helpers/billing'
import type { SubscriptionState } from '#types/billing'
import { subscriptionOf } from '#tests/utils/billing'

const periodStart = DateTime.fromISO('2027-01-01T00:00:00Z')
const periodEnd = DateTime.fromISO('2028-01-01T00:00:00Z')
const period = { periodStart, periodEnd }

test.group('paidUntil', () => {
  test('a renewing subscription lasts a little longer than its period', ({ assert }) => {
    const until = paidUntil(subscriptionOf(period))

    assert.isTrue(until!.equals(periodEnd.plus({ days: renewalMarginDays })))
  })

  test('a subscription set to end stops on that day, without a margin', ({ assert }) => {
    const until = paidUntil(subscriptionOf({ ...period, endsAt: periodEnd }))

    assert.isTrue(until!.equals(periodEnd))
  })

  test('an end beyond the current period waits for its renewals', ({ assert }) => {
    const endsAt = periodEnd.plus({ years: 1 })

    const until = paidUntil(subscriptionOf({ ...period, endsAt }))

    assert.isTrue(until!.equals(periodEnd.plus({ days: renewalMarginDays })))
  })

  test('an unpaid renewal gives its grace days, not the new period', ({ assert }) => {
    const until = paidUntil(subscriptionOf({ ...period, state: 'late' }))

    assert.isTrue(until!.equals(periodStart.plus({ days: failedPaymentGraceDays })))
  })

  test('a suspended subscription gives nothing of its period', ({ assert }) => {
    const until = paidUntil(subscriptionOf({ ...period, state: 'suspended' }))

    assert.isTrue(until!.equals(periodStart))
  })

  test('a cancelled subscription stops when it ended', ({ assert }) => {
    const endedAt = periodStart.plus({ days: 3 })

    const until = paidUntil(subscriptionOf({ ...period, state: 'ended', endedAt }))

    assert.isTrue(until!.equals(endedAt))
  })

  test('a first payment never made gives nothing', ({ assert }) => {
    assert.isNull(paidUntil(subscriptionOf({ state: 'pending' })))
  })
})

test.group('latestPaidUntil', () => {
  test('keeps the longest of several subscriptions', ({ assert }) => {
    const ended = subscriptionOf({ ...period, state: 'ended', endedAt: periodStart })
    const running = subscriptionOf({ ...period, endsAt: periodEnd })

    const until = latestPaidUntil([ended, running, subscriptionOf({ state: 'pending' })])

    assert.isTrue(until!.equals(periodEnd))
  })

  test('is null without a subscription', ({ assert }) => {
    assert.isNull(latestPaidUntil([]))
  })
})

test.group('isRunning and blocksCheckout', () => {
  const expected: Array<[SubscriptionState, boolean, boolean]> = [
    ['pending', true, false],
    ['active', true, true],
    ['late', true, true],
    ['suspended', true, true],
    ['ended', false, false],
  ]

  for (const [state, running, blocking] of expected) {
    test(`${state}: running ${running}, blocks a purchase ${blocking}`, ({ assert }) => {
      const subscription = subscriptionOf({ state })

      assert.equal(isRunning(subscription), running)
      assert.equal(blocksCheckout(subscription), blocking)
    })
  }
})
