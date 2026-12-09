import { beforeEach, describe, expect, test } from 'vitest'
import type { AuthUser } from '@calepin/shared'
import {
  CACHED_USER_KEY,
  hasPendingLogout,
  isSessionChangeElsewhere,
  readCachedUser,
  setPendingLogout,
  writeCachedUser,
} from './cached_user'

const user: AuthUser = {
  id: 'u1',
  email: 'alice@example.test',
  emailVerified: true,
  locale: 'fr',
  timeZone: 'UTC',
  plan: 'free',
  createdAt: '2026-01-01T00:00:00.000Z',
}

beforeEach(() => localStorage.clear())

test('round-trips the cached profile', () => {
  writeCachedUser(localStorage, user)
  expect(readCachedUser(localStorage)).toEqual(user)
})

test('clears the cache', () => {
  writeCachedUser(localStorage, user)
  writeCachedUser(localStorage, null)
  expect(readCachedUser(localStorage)).toBeNull()
})

test('ignores corrupt or foreign values', () => {
  localStorage.setItem(CACHED_USER_KEY, '{not json')
  expect(readCachedUser(localStorage)).toBeNull()
  localStorage.setItem(CACHED_USER_KEY, JSON.stringify({ ...user, locale: 'de' }))
  expect(readCachedUser(localStorage)).toBeNull()
})

test('remembers a pending logout until it is cleared', () => {
  expect(hasPendingLogout(localStorage)).toBe(false)
  setPendingLogout(localStorage, true)
  expect(hasPendingLogout(localStorage)).toBe(true)
  setPendingLogout(localStorage, false)
  expect(hasPendingLogout(localStorage)).toBe(false)
})

describe('isSessionChangeElsewhere', () => {
  const event = (key: string | null, newValue: string | null) => ({ key, newValue })

  test('another tab signing out or signing in as someone else changes the session', () => {
    expect(isSessionChangeElsewhere('u1', event(CACHED_USER_KEY, null))).toBe(true)
    expect(
      isSessionChangeElsewhere('u1', event(CACHED_USER_KEY, JSON.stringify({ ...user, id: 'u2' })))
    ).toBe(true)
    expect(isSessionChangeElsewhere('u1', event(null, null))).toBe(true)
  })

  test('the same user written again, another key or a signed-out tab change nothing', () => {
    expect(
      isSessionChangeElsewhere('u1', event(CACHED_USER_KEY, JSON.stringify({ ...user, locale: 'en' })))
    ).toBe(false)
    expect(isSessionChangeElsewhere('u1', event('other', null))).toBe(false)
    expect(isSessionChangeElsewhere(null, event(CACHED_USER_KEY, null))).toBe(false)
  })

  test('an unreadable profile counts as a change', () => {
    expect(isSessionChangeElsewhere('u1', event(CACHED_USER_KEY, '{oops'))).toBe(true)
  })
})
