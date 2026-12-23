import { expect, test } from 'vitest'
import { frenchSpacing } from './typography'

test('keeps French punctuation on the line of its word', () => {
  expect(frenchSpacing('Un « plan » : prêt ?')).toBe('Un «\u00a0plan\u00a0»\u00a0: prêt\u00a0?')
})

test('walks lists and objects, and leaves the other spaces alone', () => {
  expect(frenchSpacing({ items: ['a b', 'c ; d'], count: 2 })).toEqual({ items: ['a b', 'c\u00a0; d'], count: 2 })
})
