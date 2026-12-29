import { expect, test } from 'vitest'
import { scrollEdges, verticalScrollEdges } from './scroll_edges'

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

test('tells the same for a scroller that goes down', () => {
  const box = { clientHeight: 300, scrollHeight: 500 }

  expect(verticalScrollEdges({ ...box, scrollTop: 0 })).toEqual({ start: false, end: true })
  expect(verticalScrollEdges({ ...box, scrollTop: 200 })).toEqual({ start: true, end: false })
})
