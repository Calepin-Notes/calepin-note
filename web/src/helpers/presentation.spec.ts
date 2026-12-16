import { expect, test } from 'vitest'
import { clampSlide, presentationAction, slideAfter } from './presentation'

const key = (
  value: string,
  modifiers: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}
) => ({
  key: value,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...modifiers,
})

test('moves forward with the right arrow, the down arrow, Page Down, Space and Enter', () => {
  const actions = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].map((value) =>
    presentationAction(key(value))
  )
  expect(actions).toEqual(['next', 'next', 'next', 'next', 'next'])
})

test('moves back with the left arrow, the up arrow, Page Up and Backspace', () => {
  const actions = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].map((value) =>
    presentationAction(key(value))
  )
  expect(actions).toEqual(['previous', 'previous', 'previous', 'previous'])
})

test('jumps with Home and End and leaves with Escape', () => {
  expect([key('Home'), key('End'), key('Escape')].map(presentationAction)).toEqual(['first', 'last', 'exit'])
})

test('ignores other keys and keys held with a modifier', () => {
  expect(presentationAction(key('a'))).toBeNull()
  expect(presentationAction(key('ArrowRight', { metaKey: true }))).toBeNull()
  expect(presentationAction(key('ArrowRight', { ctrlKey: true }))).toBeNull()
  expect(presentationAction(key('ArrowRight', { altKey: true }))).toBeNull()
})

test('steps to the next and previous slide', () => {
  expect(slideAfter('next', 1, 4)).toBe(2)
  expect(slideAfter('previous', 1, 4)).toBe(0)
})

test('stays on the first and last slide at the ends', () => {
  expect(slideAfter('previous', 0, 4)).toBe(0)
  expect(slideAfter('next', 3, 4)).toBe(3)
})

test('jumps to the first and last slide', () => {
  expect(slideAfter('first', 2, 4)).toBe(0)
  expect(slideAfter('last', 0, 4)).toBe(3)
})

test('stays at 0 when there is no slide', () => {
  expect(slideAfter('next', 0, 0)).toBe(0)
  expect(slideAfter('last', 0, 0)).toBe(0)
})

test('keeps an index within the slides', () => {
  expect(clampSlide(7, 3)).toBe(2)
  expect(clampSlide(-1, 3)).toBe(0)
  expect(clampSlide(1, 3)).toBe(1)
})
