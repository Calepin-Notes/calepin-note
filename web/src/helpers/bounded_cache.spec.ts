import { expect, test } from 'vitest'
import { BoundedCache } from './bounded_cache'

test('keeps values until the total length goes over the limit, dropping the oldest', () => {
  const cache = new BoundedCache(10)
  cache.set('a', '1234')
  cache.set('b', '1234')
  expect(cache.size).toBe(2)

  cache.set('c', '1234')

  expect(cache.has('a')).toBe(false)
  expect(cache.get('c')).toBe('1234')
})

test('limits the number of entries too', () => {
  const cache = new BoundedCache(1000, 2)
  cache.set('a', '')
  cache.set('b', '')
  cache.set('c', '')
  expect([cache.has('a'), cache.has('b'), cache.has('c')]).toEqual([false, true, true])
})

test('replacing a value does not count it twice', () => {
  const cache = new BoundedCache(10)
  cache.set('a', '123')
  cache.set('a', '12345678')
  expect(cache.get('a')).toBe('12345678')
  expect(cache.size).toBe(1)
})

test('drops a value larger than the whole cache', () => {
  const cache = new BoundedCache(4)
  cache.set('a', '123456')
  expect(cache.has('a')).toBe(false)
})
