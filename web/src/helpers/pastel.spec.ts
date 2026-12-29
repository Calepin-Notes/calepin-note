import { expect, test } from 'vitest'
import { pastelTokens } from '@calepin/shared/brand'
import { isPastel, pastelForId, pastelClass } from './pastel'

test('re-exports the shared pastel of an id', () => {
  expect(pastelTokens).toContain(pastelForId('0190f2c3-1111'))
})

test('recognises pastel tokens', () => {
  expect(isPastel('mint')).toBe(true)
  expect(isPastel('accent')).toBe(false)
})

test('maps stored colors to classes with a fallback', () => {
  expect(pastelClass('rose')).toBe('bg-rose')
  expect(pastelClass('#fff')).toBe('bg-mint')
  expect(pastelClass(null)).toBe('bg-mint')
})
