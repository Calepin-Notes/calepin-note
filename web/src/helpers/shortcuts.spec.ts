import { expect, test } from 'vitest'
import { normalizeBinding } from './key_bindings'
import {
  usableOverride,
  bindingProblem,
  bindingsClash,
  contextsOverlap,
  defaultsConflict,
  dispatchEntries,
  findConflict,
  parseShortcutOverrides,
  reservedChords,
  withOverride,
  type BoundCommand,
} from './shortcuts'

const commands: BoundCommand[] = [
  { id: 'palette.open', context: 'app', bindings: ['mod+k'] },
  { id: 'view.allNotes', context: 'app', bindings: ['g a'] },
  { id: 'note.duplicate', context: 'list', bindings: ['mod+d'] },
  { id: 'format.bold', context: 'editor', bindings: ['mod+b'] },
]

test('parses stored overrides, normalizing bindings and dropping invalid entries', () => {
  const raw = JSON.stringify({ a: ['Mod+Shift+D'], b: [], c: ['cmd+x'], f: ['g a b'], d: 'mod+d', e: [3] })
  expect(parseShortcutOverrides(raw)).toEqual({ a: ['mod+shift+d'], b: [] })
})

test('falls back to no overrides on unreadable data', () => {
  expect(parseShortcutOverrides(null)).toEqual({})
  expect(parseShortcutOverrides('{oops')).toEqual({})
  expect(parseShortcutOverrides('[1]')).toEqual({})
})

test('sets and removes one override without touching the others', () => {
  const overrides = withOverride({ a: ['g a'] }, 'b', [])
  expect(overrides).toEqual({ a: ['g a'], b: [] })
  expect(withOverride(overrides, 'a', null)).toEqual({ b: [] })
})

test('app shortcuts overlap every context; list and editor do not overlap', () => {
  expect(contextsOverlap('app', 'editor')).toBe(true)
  expect(contextsOverlap('list', 'list')).toBe(true)
  expect(contextsOverlap('list', 'editor')).toBe(false)
})

test('bindings clash when equal or when one starts the other', () => {
  expect(bindingsClash('mod+k', 'mod+k')).toBe(true)
  expect(bindingsClash('g', 'g n')).toBe(true)
  expect(bindingsClash('mod+k mod+s', 'mod+k')).toBe(true)
  expect(bindingsClash('g a', 'g n')).toBe(false)
  expect(bindingsClash('mod+k', 'mod+k+x')).toBe(false)
})

test('finds the command already using a binding in an overlapping context', () => {
  expect(findConflict('mod+k', { id: 'format.bold', context: 'editor' }, commands)).toEqual({
    commandId: 'palette.open',
    binding: 'mod+k',
  })
  expect(findConflict('g', { id: 'note.duplicate', context: 'list' }, commands)?.commandId).toBe(
    'view.allNotes'
  )
})

test('reports no conflict across separate contexts or with the command itself', () => {
  expect(findConflict('mod+d', { id: 'format.bold', context: 'editor' }, commands)).toBeNull()
  expect(findConflict('mod+k', { id: 'palette.open', context: 'app' }, commands)).toBeNull()
})

test('dispatches app and list bindings outside text fields', () => {
  const entries = dispatchEntries(commands, false)
  expect(entries.map((entry) => entry.chords.join(' '))).toEqual(['mod+k', 'g a', 'mod+d'])
})

test('keeps only app bindings with Ctrl/Cmd while typing', () => {
  const entries = dispatchEntries(commands, true)
  expect(entries.map((entry) => entry.value.id)).toEqual(['palette.open'])
})

test('requires Ctrl/Cmd or Alt for an editor binding', () => {
  expect(bindingProblem('x', 'editor')).toBe('needsModifier')
  expect(bindingProblem('shift+x', 'editor')).toBe('needsModifier')
  expect(bindingProblem('alt+x', 'editor')).toBeNull()
  expect(bindingProblem('mod+j', 'editor')).toBeNull()
  expect(bindingProblem('ctrl+x', 'editor')).toBeNull()
})

test('refuses a bare navigation or activation key to start an app or list binding', () => {
  expect(bindingProblem('enter', 'list')).toBe('navigationKey')
  expect(bindingProblem('space x', 'app')).toBe('navigationKey')
  expect(bindingProblem('shift+tab', 'list')).toBe('navigationKey')
  expect(bindingProblem('arrowdown', 'app')).toBe('navigationKey')
  expect(bindingProblem('backspace', 'list')).toBe('navigationKey')
})

test('accepts plain keys, sequences and navigation keys with a modifier outside the editor', () => {
  expect(bindingProblem('g x', 'list')).toBeNull()
  expect(bindingProblem('g enter', 'list')).toBeNull()
  expect(bindingProblem('mod+enter', 'app')).toBeNull()
  expect(bindingProblem('alt+arrowup', 'list')).toBeNull()
})

test('refuses the clipboard, undo, select all and find keys in every context', () => {
  expect(bindingProblem('mod+c', 'editor')).toBe('reserved')
  expect(bindingProblem('mod+v', 'app')).toBe('reserved')
  expect(bindingProblem('mod+z', 'list')).toBe('reserved')
  expect(bindingProblem('mod+shift+z', 'app')).toBe('reserved')
  expect(bindingProblem('mod+f', 'editor')).toBe('reserved')
})

test('refuses the line-editing Ctrl keys of macOS text fields', () => {
  expect(bindingProblem('ctrl+a', 'app')).toBe('reserved')
  expect(bindingProblem('ctrl+e', 'editor')).toBe('reserved')
})

test('refuses a sequence starting with a reserved chord, not one ending with it', () => {
  expect(bindingProblem('mod+c g', 'app')).toBe('reserved')
  expect(bindingProblem('mod+k mod+c', 'app')).toBeNull()
})

test('keeps reserved chords in canonical form', () => {
  expect([...reservedChords].every((chord) => normalizeBinding(chord) === chord)).toBe(true)
})

test('ignores a stored override using a reserved chord', () => {
  expect(usableOverride({ a: ['mod+c'] }, { id: 'a', context: 'app' })).toBeNull()
})

test('finds the command that took a default binding away', () => {
  const taken: BoundCommand[] = [...commands, { id: 'view.trash', context: 'app', bindings: ['mod+d'] }]
  const duplicate = { id: 'note.duplicate', context: 'list' as const, bindings: ['mod+d'] }

  expect(defaultsConflict(duplicate, taken)).toEqual({ commandId: 'view.trash', binding: 'mod+d' })
})

test('reports no conflict when the default bindings are free', () => {
  const duplicate = { id: 'note.duplicate', context: 'list' as const, bindings: ['mod+d'] }

  expect(defaultsConflict(duplicate, commands)).toBeNull()
})

test('uses a stored override only when every binding is allowed in its context', () => {
  const overrides = { a: ['enter'], b: ['mod+enter'], c: ['x'], d: [], toString: ['g t'] }

  expect(usableOverride(overrides, { id: 'a', context: 'list' })).toBeNull()
  expect(usableOverride(overrides, { id: 'b', context: 'list' })).toEqual(['mod+enter'])
  expect(usableOverride(overrides, { id: 'c', context: 'editor' })).toBeNull()
  expect(usableOverride(overrides, { id: 'c', context: 'app' })).toEqual(['x'])
  expect(usableOverride(overrides, { id: 'd', context: 'app' })).toEqual([])
  expect(usableOverride(overrides, { id: 'e', context: 'app' })).toBeNull()
  expect(usableOverride({}, { id: 'toString', context: 'app' })).toBeNull()
})
