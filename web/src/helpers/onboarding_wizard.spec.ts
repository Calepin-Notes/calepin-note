import { expect, test } from 'vitest'
import {
  isLastWizardStep,
  moveWizardStep,
  toggleInOrder,
  wizardProgress,
  wizardStepAt,
  wizardSteps,
} from './onboarding_wizard'

test('lists the five steps in order', () => {
  expect(wizardSteps).toEqual(['welcome', 'structures', 'agent', 'plan', 'tour'])
})

test('gives the step at an index, kept inside the list', () => {
  expect(wizardStepAt(0)).toBe('welcome')
  expect(wizardStepAt(2)).toBe('agent')
  expect(wizardStepAt(-3)).toBe('welcome')
  expect(wizardStepAt(99)).toBe('tour')
  expect(wizardStepAt(Number.NaN)).toBe('welcome')
})

test('moves forward and back without leaving the list', () => {
  expect(moveWizardStep(0, 1)).toBe(1)
  expect(moveWizardStep(1, -1)).toBe(0)
  expect(moveWizardStep(0, -1)).toBe(0)
  expect(moveWizardStep(4, 1)).toBe(4)
})

test('knows the last step', () => {
  expect(isLastWizardStep(3)).toBe(false)
  expect(isLastWizardStep(4)).toBe(true)
})

test('counts the current step in the progress', () => {
  expect(wizardProgress(0)).toEqual({ value: 1, max: 5 })
  expect(wizardProgress(4)).toEqual({ value: 5, max: 5 })
})

test('toggles a value, keeping the reference order', () => {
  const order = ['a', 'b', 'c']

  expect(toggleInOrder(['c'], 'a', order)).toEqual(['a', 'c'])
  expect(toggleInOrder(['a', 'c'], 'a', order)).toEqual(['c'])
  expect(toggleInOrder([], 'b', order)).toEqual(['b'])
})
