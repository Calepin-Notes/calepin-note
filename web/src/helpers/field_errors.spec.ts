import { expect, test } from 'vitest'
import { fieldErrorMessage } from './field_errors'

test('returns null without error', () => {
  expect(fieldErrorMessage(undefined)).toBeNull()
})

test('maps a known rule with its parameters', () => {
  expect(fieldErrorMessage({ rule: 'minLength', message: 'x' })).toEqual({
    key: 'common.validation.minLength',
    params: { min: 10 },
  })
})

test('maps an unknown rule to a generic message', () => {
  expect(fieldErrorMessage({ rule: 'weird', message: 'x' })?.key).toBe('common.validation.required')
})
