import { expect, test } from 'vitest'
import { safeRedirect } from './redirect'

test('keeps an in-app path', () => {
  expect(safeRedirect('/notes?x=1')).toBe('/notes?x=1')
})

test('rejects external or malformed targets', () => {
  expect(safeRedirect('https://evil.test')).toBe('/')
  expect(safeRedirect('//evil.test')).toBe('/')
  expect(safeRedirect('/\\evil.test')).toBe('/')
  expect(safeRedirect(undefined)).toBe('/')
  expect(safeRedirect(['/a'])).toBe('/')
})
