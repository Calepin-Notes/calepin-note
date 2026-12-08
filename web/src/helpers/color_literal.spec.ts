import { expect, test } from 'vitest'
import { colorLiteral } from './color_literal'

test('recognizes hex colors', () => {
  expect(colorLiteral('#fff')).toBe('#fff')
  expect(colorLiteral(' #E8573A ')).toBe('#E8573A')
  expect(colorLiteral('#E8573A80')).toBe('#E8573A80')
})

test('recognizes rgb and hsl, comma or space separated', () => {
  expect(colorLiteral('rgb(232, 87, 58)')).toBe('rgb(232, 87, 58)')
  expect(colorLiteral('rgba(232 87 58 / 50%)')).toBe('rgba(232 87 58 / 50%)')
  expect(colorLiteral('hsl(10deg, 79%, 57%)')).toBe('hsl(10deg, 79%, 57%)')
})

test('rejects anything else', () => {
  expect(colorLiteral('#ggg')).toBeNull()
  expect(colorLiteral('#12345')).toBeNull()
  expect(colorLiteral('rgb(1, 2)')).toBeNull()
  expect(colorLiteral('url(javascript:alert(1))')).toBeNull()
  expect(colorLiteral('')).toBeNull()
})
