import { expect, test } from 'vitest'
import { decodeDraggedIds, dragKindOf, dragTypes, encodeDraggedIds } from './drag'

test('round-trips dragged ids', () => {
  expect(decodeDraggedIds(encodeDraggedIds(['a', 'b']))).toEqual(['a', 'b'])
})

test('ignores malformed payloads', () => {
  expect(decodeDraggedIds('nope')).toEqual([])
  expect(decodeDraggedIds('{"a":1}')).toEqual([])
  expect(decodeDraggedIds('["a",2]')).toEqual(['a'])
})

test('detects the drag kind', () => {
  expect(dragKindOf(['text/plain', dragTypes.notebook])).toBe('notebook')
  expect(dragKindOf([dragTypes.notes])).toBe('notes')
  expect(dragKindOf(['Files'])).toBeNull()
})
