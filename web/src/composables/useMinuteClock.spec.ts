import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { effectScope } from 'vue'
import { useMinuteClock } from './useMinuteClock'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-03-04T10:00:00.000Z'))
})
afterEach(() => vi.useRealTimers())

test('gives the current time and moves on every minute', () => {
  const scope = effectScope()
  const now = scope.run(() => useMinuteClock())

  expect(now?.value).toBe(Date.parse('2026-03-04T10:00:00.000Z'))
  vi.advanceTimersByTime(60_000)

  expect(now?.value).toBe(Date.parse('2026-03-04T10:01:00.000Z'))
  scope.stop()
})

test('shares one timer between users and stops it with the last one', () => {
  const first = effectScope()
  const second = effectScope()
  first.run(() => useMinuteClock())
  second.run(() => useMinuteClock())

  expect(vi.getTimerCount()).toBe(1)
  first.stop()
  expect(vi.getTimerCount()).toBe(1)
  second.stop()

  expect(vi.getTimerCount()).toBe(0)
})

test('starts again from the current time after a stop', () => {
  const first = effectScope()
  first.run(() => useMinuteClock())
  first.stop()
  vi.setSystemTime(new Date('2026-03-04T12:00:00.000Z'))
  const second = effectScope()

  const now = second.run(() => useMinuteClock())

  expect(now?.value).toBe(Date.parse('2026-03-04T12:00:00.000Z'))
  second.stop()
})
