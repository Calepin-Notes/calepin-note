import { afterEach, expect, test } from 'vitest'
import { focusIsLost } from './focus'

afterEach(() => document.body.replaceChildren())

test('the focus is lost when it sits on the page itself', () => {
  ;(document.activeElement as HTMLElement | null)?.blur()

  expect(focusIsLost(document)).toBe(true)
})

test('the focus is lost when nothing holds it', () => {
  expect(focusIsLost({ activeElement: null, body: document.body })).toBe(true)
})

test('the focus is not lost when a control holds it', () => {
  const button = document.createElement('button')
  document.body.append(button)

  button.focus()

  expect(focusIsLost(document)).toBe(false)
})
