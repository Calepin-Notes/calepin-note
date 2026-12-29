import { expect, test } from 'vitest'
import { clampSlide, presentationAction, slideAfter, slidePageStep, slideScrollStep } from './presentation'

interface KeyOptions {
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  target: EventTarget | null
}

const key = (value: string, options: Partial<KeyOptions> = {}) => ({
  key: value,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  target: document.body as EventTarget | null,
  ...options,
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

test('leaves Enter and Space to a focused button or link', () => {
  const button = document.createElement('button')
  const icon = document.createElement('span')
  button.append(icon)
  const link = document.createElement('a')
  link.href = 'https://example.test'

  expect(presentationAction(key('Enter', { target: button }))).toBeNull()
  expect(presentationAction(key(' ', { target: icon }))).toBeNull()
  expect(presentationAction(key('Enter', { target: link }))).toBeNull()
})

test('still moves with the arrows and leaves with Escape from a focused button', () => {
  const button = document.createElement('button')

  expect(presentationAction(key('ArrowRight', { target: button }))).toBe('next')
  expect(presentationAction(key('Escape', { target: button }))).toBe('exit')
})

test('moves with Enter and Space when no control has the focus', () => {
  expect(presentationAction(key('Enter', { target: null }))).toBe('next')
  expect(presentationAction(key(' ', { target: document.createElement('p') }))).toBe('next')
})

/** A slide of 2000 px in a window of 1000. */
const tall = (scrollTop: number) => ({ scrollTop, clientHeight: 1000, scrollHeight: 2000 })
const press = (value: string, repeat = false) => ({ key: value, repeat })

test('goes through a tall slide by a line with the arrows, by a page with Space and the page keys', () => {
  expect(slideScrollStep(press('ArrowDown'), tall(0))).toBe(150)
  expect(slideScrollStep(press('ArrowUp'), tall(500))).toBe(-150)
  expect(['PageDown', ' '].map((value) => slideScrollStep(press(value), tall(0)))).toEqual([850, 850])
  expect(slideScrollStep(press('PageUp'), tall(500))).toBe(-850)
  expect(slidePageStep(tall(0))).toBe(850)
})

test('changes slide at the edges of a tall slide, and when the slide fits', () => {
  expect(slideScrollStep(press('ArrowDown'), tall(1000))).toBeNull()
  expect(slideScrollStep(press('PageUp'), tall(0))).toBeNull()
  expect(
    slideScrollStep(press('ArrowDown'), { scrollTop: 0, clientHeight: 1000, scrollHeight: 1000 })
  ).toBeNull()
})

test('always changes slide with Left, Right, Enter, Backspace, Home and End', () => {
  const keys = ['ArrowLeft', 'ArrowRight', 'Enter', 'Backspace', 'Home', 'End']
  expect(keys.map((value) => slideScrollStep(press(value), tall(500)))).toEqual(keys.map(() => null))
})

test('a key held down stops at the edge of a tall slide', () => {
  expect(slideScrollStep(press('ArrowDown', true), tall(500))).toBe(150)
  expect(slideScrollStep(press('ArrowDown', true), tall(1000))).toBe(0)
  expect(slideScrollStep(press('ArrowRight', true), tall(1000))).toBeNull()
})
