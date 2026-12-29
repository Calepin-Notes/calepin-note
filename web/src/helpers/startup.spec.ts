import { beforeEach, expect, test } from 'vitest'
import { accountUser } from '@/test/account'
import { setPendingLogout, writeCachedUser } from './cached_user'
import { opensOnNotes, startupPane } from './startup'

beforeEach(() => localStorage.clear())

test('the notes address opens on the notes for a user signed in on this device', () => {
  writeCachedUser(localStorage, accountUser)

  expect(opensOnNotes('/', localStorage)).toBe(true)
  expect(opensOnNotes('/settings/account', localStorage)).toBe(false)
})

test('nobody signed in on this device: not on the notes', () => {
  expect(opensOnNotes('/', localStorage)).toBe(false)
})

test('a logout made offline counts as signed out', () => {
  writeCachedUser(localStorage, accountUser)
  setPendingLogout(localStorage, true)

  expect(opensOnNotes('/', localStorage)).toBe(false)
})

test('a phone opens on the sidebar, or on the list its address names', () => {
  expect(startupPane('')).toBe('sidebar')
  expect(startupPane('?pane=list')).toBe('list')
  expect(startupPane('?pane=editor')).toBe('list')
})
