import { expect, test } from 'vitest'
import { sameEmail } from './email'

test('compares e-mail addresses ignoring case and surrounding spaces', () => {
  expect(sameEmail('Alice@Example.test', ' alice@example.test ')).toBe(true)
})

test('tells different addresses apart', () => {
  expect(sameEmail('alice@example.test', 'bob@example.test')).toBe(false)
})
