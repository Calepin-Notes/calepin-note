import { expect, test } from 'vitest'
import { readCookie, readSetCookie } from './cookies'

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

test('reads and decodes a cookie from Set-Cookie headers', () => {
  const headers = ['session=s; Path=/; HttpOnly', 'XSRF-TOKEN=e%3Aabc; Max-Age=7200; Path=/; SameSite=Lax']

  expect(readSetCookie(headers, 'XSRF-TOKEN')).toBe('e:abc')
})

test('keeps the last value when a cookie is set twice', () => {
  expect(readSetCookie(['XSRF-TOKEN=old; Path=/', 'XSRF-TOKEN=new; Path=/'], 'XSRF-TOKEN')).toBe('new')
})

test('returns null for a cleared cookie and undefined for one that is not set', () => {
  expect(readSetCookie(['XSRF-TOKEN=; Max-Age=0; Path=/'], 'XSRF-TOKEN')).toBeNull()
  expect(readSetCookie(['session=s; Path=/'], 'XSRF-TOKEN')).toBeUndefined()
  expect(readSetCookie([], 'XSRF-TOKEN')).toBeUndefined()
})

test('does not match a Set-Cookie whose name only starts the same', () => {
  expect(readSetCookie(['XSRF-TOKEN-OLD=1; Path=/'], 'XSRF-TOKEN')).toBeUndefined()
})

test('ignores a Set-Cookie whose value is not properly encoded', () => {
  expect(readSetCookie(['XSRF-TOKEN=%E0%A4%A; Path=/'], 'XSRF-TOKEN')).toBeUndefined()
  expect(readSetCookie(['XSRF-TOKEN=good; Path=/', 'XSRF-TOKEN=%; Path=/'], 'XSRF-TOKEN')).toBe('good')
})
