import { expect, test } from 'vitest'
import { scrollEdges } from './scroll_edges'

test('hides nothing when everything fits', () => {
  expect(scrollEdges({ scrollLeft: 0, clientWidth: 300, scrollWidth: 300 })).toEqual({
    start: false,
    end: false,
  })
})

test('hides what follows at the start, both sides in the middle, what precedes at the end', () => {
  const box = { clientWidth: 300, scrollWidth: 500 }

  expect(scrollEdges({ ...box, scrollLeft: 0 })).toEqual({ start: false, end: true })
  expect(scrollEdges({ ...box, scrollLeft: 100 })).toEqual({ start: true, end: true })
  expect(scrollEdges({ ...box, scrollLeft: 200 })).toEqual({ start: true, end: false })
})

test('ignores a rounding pixel at the end', () => {
  expect(scrollEdges({ scrollLeft: 199.4, clientWidth: 300, scrollWidth: 500 }).end).toBe(false)
})
