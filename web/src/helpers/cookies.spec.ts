import { expect, test } from 'vitest'
import { readCookie } from './cookies'

test('reads and decodes a cookie among others', () => {
  expect(readCookie('a=1; XSRF-TOKEN=e%3Aabc; b=2', 'XSRF-TOKEN')).toBe('e:abc')
})

test('returns null when absent', () => {
  expect(readCookie('a=1', 'XSRF-TOKEN')).toBeNull()
  expect(readCookie('', 'XSRF-TOKEN')).toBeNull()
})

test('does not match a cookie whose name only starts the same', () => {
  expect(readCookie('XSRF-TOKEN-OLD=1', 'XSRF-TOKEN')).toBeNull()
})
