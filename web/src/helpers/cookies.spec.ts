import { expect, test } from 'vitest'
import { readCookie, readSetCookie, setCookiesOf } from './cookies'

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

/** Headers of an engine without `getSetCookie()` (WebKit before Safari 17). */
function legacyHeaders(joined: string | null): Headers {
  return { get: (name: string) => (name.toLowerCase() === 'set-cookie' ? joined : null) } as unknown as Headers
}

test('lists the Set-Cookie headers with getSetCookie when the engine has it', () => {
  const headers = new Headers()
  headers.append('Set-Cookie', 'a=1; Path=/')
  headers.append('Set-Cookie', 'b=2; Path=/')

  expect(setCookiesOf(headers)).toEqual(['a=1; Path=/', 'b=2; Path=/'])
})

test('splits joined Set-Cookie headers without cutting an Expires date', () => {
  const headers = legacyHeaders(
    'session=s; Expires=Thu, 01 Jan 2099 00:00:00 GMT; HttpOnly, XSRF-TOKEN=e%3Aabc; Path=/'
  )

  expect(setCookiesOf(headers)).toEqual([
    'session=s; Expires=Thu, 01 Jan 2099 00:00:00 GMT; HttpOnly',
    'XSRF-TOKEN=e%3Aabc; Path=/',
  ])
})

test('returns no Set-Cookie header when an engine without getSetCookie has none', () => {
  expect(setCookiesOf(legacyHeaders(null))).toEqual([])
})
