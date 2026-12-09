import { expect, test } from 'vitest'
import { pastelTokens } from '../brand.js'
import { pastelForId } from './pastel.js'

test('returns a stable pastel for an id', () => {
  expect(pastelForId('abc')).toBe(pastelForId('abc'))
  expect(pastelTokens).toContain(pastelForId('0190f2c3-1111'))
})

test('spreads ids across pastels', () => {
  const used = new Set(Array.from({ length: 40 }, (_, index) => pastelForId(`id-${index}`)))
  expect(used.size).toBeGreaterThan(1)
})
