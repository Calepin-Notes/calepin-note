import { expect, test } from 'vitest'
import { freePlan, plans } from './entities.js'
import { planErrorCodes } from './plans.js'

test('the free plan is one of the plans', () => {
  expect(plans).toContain(freePlan)
})

test('plan error codes follow the E_ convention and are unique', () => {
  const codes = Object.values(planErrorCodes)

  expect(codes.every((code) => code.startsWith('E_PLAN_'))).toBe(true)
  expect(new Set(codes).size).toBe(codes.length)
})
