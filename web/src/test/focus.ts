import { expect } from 'vitest'

/** A refused field is ready for another try: it has the focus, and its text is selected to be replaced. */
export function expectAskedAgain(input: HTMLInputElement): void {
  expect(document.activeElement).toBe(input)
  expect(input.value).not.toBe('')
  expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length])
}
