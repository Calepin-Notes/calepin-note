import { expect, test } from 'vitest'
import { isKeyboardOpen, isZoomed, keyboardInset, keyboardMinHeight, usesEditBar } from './keyboard_inset'

test('measures the strip the keyboard hides below the visual viewport', () => {
  expect(keyboardInset({ layoutHeight: 844, height: 500, offsetTop: 0, scale: 1 })).toBe(344)
})

test('takes a scrolled visual viewport into account', () => {
  expect(keyboardInset({ layoutHeight: 844, height: 500, offsetTop: 100.4, scale: 1 })).toBe(244)
})

test('is zero without a keyboard or without a visual viewport', () => {
  expect(keyboardInset({ layoutHeight: 844, height: 844, offsetTop: 0, scale: 1 })).toBe(0)
  expect(keyboardInset(null)).toBe(0)
})

test('does not take a pinch-zoom for a keyboard', () => {
  expect(keyboardInset({ layoutHeight: 844, height: 422, offsetTop: 0, scale: 2 })).toBe(0)
  expect(keyboardInset({ layoutHeight: 844, height: 281, offsetTop: 300, scale: 3 })).toBe(0)
})

test('tells a pinch-zoom from rounding of the scale', () => {
  expect(isZoomed(1.5)).toBe(true)
  expect(isZoomed(0.5)).toBe(true)
  expect(isZoomed(1.0001)).toBe(false)
  expect(keyboardInset({ layoutHeight: 844, height: 500, offsetTop: 0, scale: 1.0001 })).toBe(344)
})

test('never goes below zero', () => {
  expect(keyboardInset({ layoutHeight: 800, height: 844, offsetTop: 0, scale: 1 })).toBe(0)
})

test('uses the edit bar on a phone, keyboard measured or not', () => {
  expect(usesEditBar({ phone: true, coarsePointer: true, keyboardInset: 0 })).toBe(true)
  expect(usesEditBar({ phone: true, coarsePointer: false, keyboardInset: 0 })).toBe(true)
})

test('uses the edit bar on a larger touch screen only with an on-screen keyboard', () => {
  expect(usesEditBar({ phone: false, coarsePointer: true, keyboardInset: 300 })).toBe(true)
  expect(usesEditBar({ phone: false, coarsePointer: true, keyboardInset: 0 })).toBe(false)
})

test('never uses the edit bar with a mouse on a large screen', () => {
  expect(usesEditBar({ phone: false, coarsePointer: false, keyboardInset: 300 })).toBe(false)
})

test('tells a keyboard from browser chrome sliding away', () => {
  expect(isKeyboardOpen(56)).toBe(false)
  expect(isKeyboardOpen(keyboardMinHeight)).toBe(true)
})
