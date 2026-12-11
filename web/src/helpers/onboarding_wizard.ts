/**
 * Steps of the first-launch assistant (SPEC §8.9), in order: welcome,
 * starter structures, connecting an AI agent, the example of working with
 * an agent, then the short tour.
 */
export const wizardSteps = ['welcome', 'structures', 'agent', 'plan', 'tour'] as const
export type WizardStep = (typeof wizardSteps)[number]

/** The step at an index, kept inside the list. */
export function wizardStepAt(index: number): WizardStep {
  const last = wizardSteps.length - 1
  return wizardSteps[Math.min(Math.max(Math.trunc(index) || 0, 0), last)] ?? 'welcome'
}

/** Index after a move of `delta` steps, kept inside the list. */
export function moveWizardStep(index: number, delta: number): number {
  return Math.min(Math.max(index + delta, 0), wizardSteps.length - 1)
}

export function isLastWizardStep(index: number): boolean {
  return index >= wizardSteps.length - 1
}

/** Value and maximum of the progress bar: the first step already counts. */
export function wizardProgress(index: number): { value: number; max: number } {
  return { value: wizardSteps.indexOf(wizardStepAt(index)) + 1, max: wizardSteps.length }
}

/** `values` with `value` added or removed, in the order of `order`. */
export function toggleInOrder<T>(values: readonly T[], value: T, order: readonly T[]): T[] {
  const next = values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
  return order.filter((item) => next.includes(item))
}
