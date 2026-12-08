import { beforeEach, expect, test } from 'vitest'
import type { AuthUser } from '@calepin/shared'
import {
  CACHED_USER_KEY,
  hasPendingLogout,
  readCachedUser,
  setPendingLogout,
  writeCachedUser,
} from './cached_user'

const user: AuthUser = {
  id: 'u1',
  email: 'alice@example.test',
  emailVerified: true,
  locale: 'fr',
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
