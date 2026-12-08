import { expect, test } from 'vitest'
import { pastelTokens } from '@calepin/shared/brand'
import { isPastel, pastelForId, pastelClass } from './pastel'

test('returns a stable pastel for an id', () => {
  expect(pastelForId('abc')).toBe(pastelForId('abc'))
  expect(pastelTokens).toContain(pastelForId('0190f2c3-1111'))
})

test('spreads ids across pastels', () => {
  const used = new Set(Array.from({ length: 40 }, (_, index) => pastelForId(`id-${index}`)))
  expect(used.size).toBeGreaterThan(1)
})

test('recognises pastel tokens', () => {
  expect(isPastel('mint')).toBe(true)
  expect(isPastel('coral')).toBe(false)
})

test('maps stored colors to classes with a fallback', () => {
  expect(pastelClass('rose')).toBe('bg-rose')
  expect(pastelClass('#fff')).toBe('bg-mint')
  expect(pastelClass(null)).toBe('bg-mint')
})
