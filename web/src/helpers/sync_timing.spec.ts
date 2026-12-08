import { expect, test } from 'vitest'
import { backoffDelay, delayAfterCycle, soonerDelay, syncTimings } from './sync_timing'

test('backoff starts at 2 s and doubles', () => {
  expect([1, 2, 3, 4].map(backoffDelay)).toEqual([2_000, 4_000, 8_000, 16_000])
})

test('backoff is capped at 5 minutes', () => {
  expect(backoffDelay(9)).toBe(300_000)
  expect(backoffDelay(50)).toBe(syncTimings.backoffMaxMs)
})

test('backoff treats zero failures like the first one', () => {
  expect(backoffDelay(0)).toBe(2_000)
})

test('the sooner of two delays wins', () => {
  expect(soonerDelay(2_000, null)).toBe(2_000)
  expect(soonerDelay(2_000, 30_000)).toBe(2_000)
  expect(soonerDelay(30_000, 2_000)).toBe(2_000)
})

test('plans the next cycle at once after a trigger, soon after busy, else periodically', () => {
  expect(delayAfterCycle('synced', true)).toBe(0)
  expect(delayAfterCycle('busy', true)).toBe(0)
  expect(delayAfterCycle('busy', false)).toBe(syncTimings.afterWriteMs)
  expect(delayAfterCycle('synced', false)).toBe(syncTimings.intervalMs)
})
