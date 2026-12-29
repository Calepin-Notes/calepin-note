import { expect, test } from 'vitest'
import { linearGrowth, timeGrowth } from './time_growth.js'

const numbers = (size: number) => Array.from({ length: size }, (_, index) => index)

test('a linear function stays under the limit', () => {
  const growth = timeGrowth({
    size: 800_000,
    input: numbers,
    run: (values) => values.reduce((sum, value) => sum + Math.sqrt(value), 0),
  })

  expect(growth).toBeLessThan(linearGrowth)
})

test('a quadratic function goes over the limit', () => {
  const growth = timeGrowth({
    size: 16_000,
    input: numbers,
    run: (values) => values.filter((value) => values.lastIndexOf(-value - 1) >= 0),
  })

  expect(growth).toBeGreaterThan(linearGrowth)
})

test('a time too short to be measured counts as no growth', () => {
  expect(timeGrowth({ size: 16, input: numbers, run: (values) => values.length })).toBe(1)
})
