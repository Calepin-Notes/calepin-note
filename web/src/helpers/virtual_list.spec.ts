import { expect, test } from 'vitest'
import { listPadding, rowIndexOf, viewportRect } from './virtual_list'

test('pads above the first rendered row and below the last one', () => {
  const rows = [
    { start: 400, end: 480 },
    { start: 484, end: 560 },
  ]

  expect(listPadding(rows, 2000)).toEqual({ top: 400, bottom: 1440 })
})

test('has no padding without rendered rows', () => {
  expect(listPadding([], 0)).toEqual({ top: 0, bottom: 0 })
})

test('never pads below with a negative size while sizes are measured', () => {
  expect(listPadding([{ start: 0, end: 120 }], 100)).toEqual({ top: 0, bottom: 0 })
})

test('finds the row of a listed note only', () => {
  expect(rowIndexOf(['a', 'b'], 'b')).toBe(1)
  expect(rowIndexOf(['a', 'b'], 'c')).toBeNull()
  expect(rowIndexOf(['a', 'b'], null)).toBeNull()
})

test('assumes a viewport size until the scroller has a layout', () => {
  const assumed = { width: 320, height: 960 }

  expect(viewportRect({ width: 0, height: 0 }, assumed)).toBe(assumed)
  expect(viewportRect({ width: 300, height: 500 }, assumed)).toEqual({ width: 300, height: 500 })
})
