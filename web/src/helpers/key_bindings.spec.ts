import { expect, test } from 'vitest'
import {
  chordFromEvent,
  hasModKey,
  isModifierKey,
  normalizeBinding,
  normalizeChord,
  parseBinding,
  startsWithModKey,
  type ChordEvent,
} from './key_bindings'

function key(value: string, options: Partial<ChordEvent> = {}): ChordEvent {
  return { key: value, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...options }
}

test('turns Ctrl and Cmd into the same mod chord', () => {
  expect(chordFromEvent(key('d', { ctrlKey: true }))).toBe('mod+d')
  expect(chordFromEvent(key('d', { metaKey: true }))).toBe('mod+d')
})

test('keeps shift with letters, in canonical modifier order', () => {
  expect(chordFromEvent(key('D', { shiftKey: true, ctrlKey: true, altKey: true, code: 'KeyD' }))).toBe(
    'mod+alt+shift+d'
  )
})

test('drops shift when it is part of the character typed', () => {
  expect(chordFromEvent(key('?', { shiftKey: true }))).toBe('?')
})

test('keeps shift with named keys', () => {
  expect(chordFromEvent(key('ArrowUp', { shiftKey: true }))).toBe('shift+arrowup')
})

test('names space and plus keys', () => {
  expect(chordFromEvent(key(' ', { ctrlKey: true }))).toBe('mod+space')
  expect(chordFromEvent(key('+', { ctrlKey: true }))).toBe('mod+plus')
})

test('reads the physical letter when Alt changes the character (macOS)', () => {
  expect(chordFromEvent(key('∆', { altKey: true, metaKey: true, code: 'KeyJ' }))).toBe('mod+alt+j')
})

test('treats AltGr as typing a character, not as a shortcut', () => {
  const altGr = key('ó', {
    ctrlKey: true,
    altKey: true,
    code: 'KeyO',
    getModifierState: (name) => name === 'AltGraph',
  })
  expect(chordFromEvent(altGr)).toBe('ó')
})

test('ignores lone modifiers and unidentified keys', () => {
  expect(chordFromEvent(key('Control', { ctrlKey: true }))).toBeNull()
  expect(chordFromEvent(key('Dead'))).toBeNull()
  expect(isModifierKey('Shift')).toBe(true)
  expect(isModifierKey('a')).toBe(false)
})

test('normalizes chords and rejects invalid ones', () => {
  expect(normalizeChord('Shift+Mod+D')).toBe('mod+shift+d')
  expect(normalizeChord('mod+')).toBeNull()
  expect(normalizeChord('mod+shift')).toBeNull()
  expect(normalizeChord('ctrl+d')).toBeNull()
  expect(normalizeChord('mod+mod+d')).toBeNull()
})

test('parses sequences of up to three chords', () => {
  expect(parseBinding('g  n')).toEqual(['g', 'n'])
  expect(normalizeBinding(' Mod+K  mod+s ')).toBe('mod+k mod+s')
  expect(parseBinding('a b c d')).toBeNull()
  expect(parseBinding('')).toBeNull()
})

test('tells whether a binding starts with Ctrl/Cmd', () => {
  expect(hasModKey('mod+shift+d')).toBe(true)
  expect(startsWithModKey('mod+k mod+s')).toBe(true)
  expect(startsWithModKey('g n')).toBe(false)
  expect(startsWithModKey('alt+n')).toBe(false)
})
