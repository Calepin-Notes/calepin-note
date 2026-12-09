import { expect, test } from 'vitest'
import { isComposingKey, isTextEntryTarget, matchesShortcut } from './keyboard'

const key = (k: string, extra: Partial<KeyboardEventInit> = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...extra,
})

test('matches Ctrl or Cmd as the mod key', () => {
  expect(matchesShortcut(key('d', { ctrlKey: true }), { key: 'd', mod: true })).toBe(true)
  expect(matchesShortcut(key('D', { metaKey: true }), { key: 'd', mod: true })).toBe(true)
})

test('rejects missing or extra modifiers', () => {
  expect(matchesShortcut(key('d'), { key: 'd', mod: true })).toBe(false)
  expect(matchesShortcut(key('d', { ctrlKey: true, shiftKey: true }), { key: 'd', mod: true })).toBe(false)
  expect(matchesShortcut(key('d', { ctrlKey: true, altKey: true }), { key: 'd', mod: true })).toBe(false)
})

test('detects text entry targets', () => {
  expect(isTextEntryTarget(document.createElement('input'))).toBe(true)
  expect(isTextEntryTarget(document.createElement('textarea'))).toBe(true)
  expect(isTextEntryTarget(document.createElement('button'))).toBe(false)
  expect(isTextEntryTarget(null)).toBe(false)
})

test('tells a key press of an input method composition', () => {
  expect(isComposingKey({ isComposing: true, keyCode: 13 })).toBe(true)
  expect(isComposingKey({ isComposing: false, keyCode: 229 })).toBe(true)
  expect(isComposingKey({ isComposing: false, keyCode: 13 })).toBe(false)
  expect(isComposingKey({})).toBe(false)
})
