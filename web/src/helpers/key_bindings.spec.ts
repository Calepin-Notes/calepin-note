import { expect, test } from 'vitest'
import {
  chordFromEvent,
  hasCommandModifier,
  hasModKey,
  maxChords,
  isModifierKey,
  normalizeBinding,
  normalizeChord,
  parseBinding,
  startsWithModKey,
  typesCharacter,
  type ChordEvent,
} from './key_bindings'

function key(value: string, options: Partial<ChordEvent> = {}): ChordEvent {
  return { key: value, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...options }
}

const apple = true
const pc = false

test('turns Ctrl into mod on Windows and Linux', () => {
  expect(chordFromEvent(key('d', { ctrlKey: true }), pc)).toBe('mod+d')
})

test('turns Cmd, and only Cmd, into mod on Apple platforms', () => {
  expect(chordFromEvent(key('d', { metaKey: true }), apple)).toBe('mod+d')
  expect(chordFromEvent(key('e', { ctrlKey: true }), apple)).toBe('ctrl+e')
  expect(chordFromEvent(key('k', { ctrlKey: true, metaKey: true }), apple)).toBe('ctrl+mod+k')
})

test('leaves the Windows/Super key to the system', () => {
  expect(chordFromEvent(key('d', { metaKey: true }), pc)).toBeNull()
})

test('keeps shift with letters, in canonical modifier order', () => {
  expect(chordFromEvent(key('D', { shiftKey: true, ctrlKey: true, altKey: true, code: 'KeyD' }), pc)).toBe(
    'mod+alt+shift+d'
  )
})

test('drops shift when it is part of the character typed', () => {
  expect(chordFromEvent(key('?', { shiftKey: true }), pc)).toBe('?')
})

test('keeps shift with named keys', () => {
  expect(chordFromEvent(key('ArrowUp', { shiftKey: true }), pc)).toBe('shift+arrowup')
})

test('names space and plus keys', () => {
  expect(chordFromEvent(key(' ', { ctrlKey: true }), pc)).toBe('mod+space')
  expect(chordFromEvent(key('+', { ctrlKey: true }), pc)).toBe('mod+plus')
})

test('reads the physical letter when Alt changes the character (macOS)', () => {
  expect(chordFromEvent(key('∆', { altKey: true, metaKey: true, code: 'KeyJ' }), apple)).toBe('mod+alt+j')
})

const altGraph = (value: string, code: string) =>
  key(value, { ctrlKey: true, altKey: true, code, getModifierState: (name) => name === 'AltGraph' })

test('treats AltGr typing a character as typing, not as a shortcut', () => {
  expect(chordFromEvent(altGraph('ó', 'KeyO'), pc)).toBe('ó')
  expect(typesCharacter(altGraph('ś', 'KeyS'))).toBe(true)
  expect(typesCharacter(altGraph('€', 'KeyE'))).toBe(true)
  expect(typesCharacter(altGraph('@', 'Digit0'))).toBe(true)
})

test('reads Ctrl+Alt as a shortcut when AltGr types nothing on that key (Polish)', () => {
  expect(typesCharacter(altGraph('t', 'KeyT'))).toBe(false)
  expect(chordFromEvent(altGraph('t', 'KeyT'), pc)).toBe('mod+alt+t')
})

test('reads Ctrl+Alt as a shortcut on AZERTY, where letters sit on other key codes', () => {
  expect(chordFromEvent(altGraph('n', 'KeyN'), pc)).toBe('mod+alt+n')
  expect(chordFromEvent(altGraph('a', 'KeyQ'), pc)).toBe('mod+alt+a')
})

test('reads the physical letter of a non-Latin layout with Ctrl (Russian)', () => {
  expect(chordFromEvent(key('л', { ctrlKey: true, code: 'KeyK' }), pc)).toBe('mod+k')
  expect(chordFromEvent(key('Л', { ctrlKey: true, shiftKey: true, code: 'KeyK' }), pc)).toBe('mod+shift+k')
  expect(chordFromEvent(key('у', { metaKey: true, code: 'KeyE' }), apple)).toBe('mod+e')
  expect(chordFromEvent(key('з', { ctrlKey: true, code: 'KeyP' }), apple)).toBe('ctrl+p')
})

test('keeps a non-Latin character typed without Ctrl, Cmd or Alt', () => {
  expect(chordFromEvent(key('л', { code: 'KeyK' }), pc)).toBe('л')
})

test('keeps the character of a non-Latin key without a letter code', () => {
  expect(chordFromEvent(key('ж', { ctrlKey: true, code: 'Semicolon' }), pc)).toBe('mod+ж')
})

test('is not typing without AltGr', () => {
  expect(typesCharacter(key('ś', { altKey: true, code: 'KeyS' }))).toBe(false)
})

test('reads the physical letter when Option makes a dead key (macOS Cmd+Option+N)', () => {
  expect(chordFromEvent(key('Dead', { altKey: true, metaKey: true, code: 'KeyN' }), apple)).toBe('mod+alt+n')
})

test('ignores a dead key without Alt', () => {
  expect(chordFromEvent(key('Dead', { ctrlKey: true, code: 'BracketLeft' }), pc)).toBeNull()
})

test('cannot make Ctrl+[ on AZERTY, where AltGr types the bracket', () => {
  expect(chordFromEvent(altGraph('[', 'Digit5'), pc)).toBe('[')
  expect(chordFromEvent(altGraph('\\', 'Digit8'), pc)).toBe('\\')
})

test('makes the history and sidebar chords with Ctrl+Alt on AZERTY (Windows)', () => {
  expect(chordFromEvent(altGraph('o', 'KeyO'), pc)).toBe('mod+alt+o')
  expect(chordFromEvent(altGraph('p', 'KeyP'), pc)).toBe('mod+alt+p')
  expect(chordFromEvent(altGraph('b', 'KeyB'), pc)).toBe('mod+alt+b')
})

test('makes the history and sidebar chords with Cmd+Option on AZERTY (macOS)', () => {
  expect(chordFromEvent(key('œ', { altKey: true, metaKey: true, code: 'KeyO' }), apple)).toBe('mod+alt+o')
  expect(chordFromEvent(key('π', { altKey: true, metaKey: true, code: 'KeyP' }), apple)).toBe('mod+alt+p')
  expect(chordFromEvent(key('ß', { altKey: true, metaKey: true, code: 'KeyB' }), apple)).toBe('mod+alt+b')
})

test('ignores lone modifiers and unidentified keys', () => {
  expect(chordFromEvent(key('Control', { ctrlKey: true }), pc)).toBeNull()
  expect(chordFromEvent(key('Dead'), pc)).toBeNull()
  expect(isModifierKey('Shift')).toBe(true)
  expect(isModifierKey('a')).toBe(false)
})

test('normalizes chords and rejects invalid ones', () => {
  expect(normalizeChord('Shift+Mod+D')).toBe('mod+shift+d')
  expect(normalizeChord('mod+')).toBeNull()
  expect(normalizeChord('mod+shift')).toBeNull()
  expect(normalizeChord('mod+ctrl+d')).toBe('ctrl+mod+d')
  expect(normalizeChord('cmd+d')).toBeNull()
  expect(normalizeChord('mod+mod+d')).toBeNull()
})

test('parses sequences of up to two chords, as many as the recorder takes', () => {
  expect(maxChords).toBe(2)
  expect(parseBinding('g  n')).toEqual(['g', 'n'])
  expect(normalizeBinding(' Mod+K  mod+s ')).toBe('mod+k mod+s')
  expect(parseBinding('a b c')).toBeNull()
  expect(parseBinding('')).toBeNull()
})

test('tells whether a binding starts with Ctrl/Cmd', () => {
  expect(hasModKey('mod+shift+d')).toBe(true)
  expect(startsWithModKey('mod+k mod+s')).toBe(true)
  expect(startsWithModKey('g n')).toBe(false)
  expect(startsWithModKey('alt+n')).toBe(false)
  expect(startsWithModKey('ctrl+e')).toBe(true)
})

test('tells whether a chord holds Ctrl/Cmd or Alt', () => {
  expect(hasCommandModifier('alt+n')).toBe(true)
  expect(hasCommandModifier('ctrl+e')).toBe(true)
  expect(hasCommandModifier('shift+n')).toBe(false)
})
