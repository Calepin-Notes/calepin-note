import { expect, test } from 'vitest'
import { formatByteSize } from './byte_size'

test('picks the largest fitting unit, with one decimal at most', () => {
  expect(formatByteSize(1_500_000, 'en')).toBe('1.5 MB')
  expect(formatByteSize(2_000_000_000, 'en')).toBe('2 GB')
  expect(formatByteSize(12_345, 'en')).toBe('12.3 kB')
})

test('keeps small sizes in bytes, zero included', () => {
  expect(formatByteSize(0, 'en')).toBe('0 byte')
  expect(formatByteSize(512, 'en')).toBe('512 byte')
})

test('formats in the given locale', () => {
  expect(formatByteSize(1_500_000, 'fr')).toBe('1,5\u202fMo')
})
