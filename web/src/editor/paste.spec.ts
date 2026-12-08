import { expect, test } from 'vitest'
import { linkPasteSpec } from './paste'
import { show, stateOf } from './test_state'

function paste(marked: string, text: string): string | null {
  const state = stateOf(marked)
  const spec = linkPasteSpec(state, text)
  return spec ? show(state.update(spec).state) : null
}

test('turns the selection into a link to the pasted URL', () => {
  expect(paste('see [the docs] now', 'https://example.test/a')).toBe('see [the docs](https://example.test/a)| now')
})

test('leaves plain pastes and pastes without selection alone', () => {
  expect(paste('[word]', 'not a url')).toBeNull()
  expect(paste('|', 'https://example.test')).toBeNull()
  expect(paste('[x]', 'javascript:alert(1)')).toBeNull()
})
