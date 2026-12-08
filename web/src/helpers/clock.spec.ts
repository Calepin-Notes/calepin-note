import { afterEach, expect, test, vi } from 'vitest'
import { newId, nowIso } from './clock'

afterEach(() => {
  vi.useRealTimers()
})

test('returns the current time as an ISO 8601 string', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-08T10:20:30.400Z'))

  expect(nowIso()).toBe('2026-12-08T10:20:30.400Z')
})

test('generates distinct, time-ordered UUID v7 identifiers', () => {
  const first = newId()
  const second = newId()

  expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  expect(second).not.toBe(first)
  expect([second, first].toSorted()).toEqual([first, second])
})
