import { expect, test } from 'vitest'
import { askedWaitMs, retryAfterMs } from './retry_after'
import { syncTimings } from './sync_timing'

const now = Date.parse('2026-12-29T10:00:00.000Z')
const waitOf = (headers: Record<string, string>) => retryAfterMs(new Headers(headers), now)

test('reads a number of seconds', () => {
  expect(waitOf({ 'Retry-After': '42' })).toBe(42_000)
  expect(waitOf({ 'Retry-After': ' 7 ' })).toBe(7_000)
})

test('reads an HTTP date, counted from now', () => {
  expect(waitOf({ 'Retry-After': 'Tue, 29 Dec 2026 10:01:30 GMT' })).toBe(90_000)
})

test("counts an HTTP date from the server's own clock when it gives it", () => {
  const headers = {
    'Retry-After': 'Tue, 29 Dec 2026 12:00:45 GMT',
    Date: 'Tue, 29 Dec 2026 12:00:00 GMT',
  }

  expect(waitOf(headers)).toBe(45_000)
})

test('ignores an unreadable Date header', () => {
  expect(waitOf({ 'Retry-After': 'Tue, 29 Dec 2026 10:00:10 GMT', Date: 'soon' })).toBe(10_000)
})

test('never waits longer than the longest backoff', () => {
  expect(waitOf({ 'Retry-After': '86400' })).toBe(syncTimings.backoffMaxMs)
  expect(waitOf({ 'Retry-After': '9'.repeat(400) })).toBe(syncTimings.backoffMaxMs)
  expect(waitOf({ 'Retry-After': 'Wed, 30 Dec 2026 10:00:00 GMT' })).toBe(syncTimings.backoffMaxMs)
})

test('never retries in a tight loop: zero or a past date waits the first backoff', () => {
  expect(waitOf({ 'Retry-After': '0' })).toBe(syncTimings.backoffBaseMs)
  expect(waitOf({ 'Retry-After': 'Tue, 29 Dec 2026 09:00:00 GMT' })).toBe(syncTimings.backoffBaseMs)
})

test.each(['', 'soon', '-5', '1.5', '12 s', '2026'.concat('-12-29')])(
  'an invalid value (%j) counts as absent',
  (value) => {
    expect(waitOf({ 'Retry-After': value })).toBeNull()
  }
)

test('answers null without the header', () => {
  expect(waitOf({})).toBeNull()
})

test('only a 429 asks for a wait', () => {
  const headers = { 'Retry-After': '42' }

  expect(askedWaitMs(new Response(null, { status: 429, headers }))).toBe(42_000)
  expect(askedWaitMs(new Response(null, { status: 429 }))).toBeNull()
  expect(askedWaitMs(new Response(null, { status: 503, headers }))).toBeNull()
})
