import { expect, test } from 'vitest'
import { billingErrorCodes, billingIntervals } from './billing.js'

test('the paid plan is billed by the month or by the year', () => {
  expect(billingIntervals).toEqual(['month', 'year'])
})

test('billing error codes follow the E_ convention and are unique', () => {
  const codes = Object.values(billingErrorCodes)

  expect(codes.every((code) => code.startsWith('E_BILLING_'))).toBe(true)
  expect(new Set(codes).size).toBe(codes.length)
})
