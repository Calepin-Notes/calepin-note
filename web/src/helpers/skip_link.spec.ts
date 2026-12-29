import { afterEach, expect, test } from 'vitest'
import { focusMainContent, focusMainIfLost, mainContentColumn, mainContentId } from './skip_link'

afterEach(() => document.body.replaceChildren())

test('focuses the element marked as the main content', () => {
  document.body.innerHTML = `<main><button>first</button></main><section id="${mainContentId}" tabindex="-1">x</section>`

  expect(focusMainContent()).toBe(true)

  expect(document.activeElement?.id).toBe(mainContentId)
})

test('falls back on the main landmark, made focusable', () => {
  document.body.innerHTML = '<header><a href="#">logo</a></header><main>content</main>'

  expect(focusMainContent()).toBe(true)

  expect(document.activeElement?.tagName).toBe('MAIN')
  expect(document.querySelector('main')?.getAttribute('tabindex')).toBe('-1')
})

test('reports a page without main content', () => {
  document.body.innerHTML = '<p>nothing</p>'

  expect(focusMainContent()).toBe(false)
})

test('takes the focus only when it was lost', () => {
  document.body.innerHTML = '<main>content</main><button>kept</button>'
  const button = document.querySelector('button')
  button?.focus()

  focusMainIfLost()
  expect(document.activeElement).toBe(button)

  button?.remove()
  focusMainIfLost()
  expect(document.activeElement?.tagName).toBe('MAIN')
})

test('jumps to the step shown on a phone', () => {
  expect(mainContentColumn('sidebar', false)).toBe('sidebar')
  expect(mainContentColumn('editor', false)).toBe('editor')
})

test('jumps past the sidebar to the list side by side, or to the editor without a list', () => {
  expect(mainContentColumn(null, true)).toBe('list')
  expect(mainContentColumn(null, false)).toBe('editor')
})
