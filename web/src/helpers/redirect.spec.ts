import { expect, test } from 'vitest'
import { safeRedirect, sameAddress } from './redirect'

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

test('asks for the page shown again, whole address kept', () => {
  expect(sameAddress({ path: '/settings/notes', query: { a: '1' }, hash: '#templates' })).toEqual({
    path: '/settings/notes',
    query: { a: '1' },
    hash: '#templates',
    force: true,
  })
})
