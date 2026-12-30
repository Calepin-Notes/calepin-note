import { expect, test } from 'vitest'
import {
  usableOverride,
  withoutTakenBindings,
  bindingProblem,
  bindingsClash,
  contextsOverlap,
  dispatchEntries,
  findConflict,
  parseShortcutOverrides,
  withOverride,
  type BoundCommand,
  withoutShadowedSequences,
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
  expect(bindingProblem('mod+x', 'editor')).toBeNull()
  expect(bindingProblem('ctrl+x', 'editor')).toBeNull()
})

test('allows function keys alone in the editor: they type nothing', () => {
  expect(bindingProblem('f3', 'editor')).toBeNull()
  expect(bindingProblem('shift+f12', 'editor')).toBeNull()
  expect(bindingProblem('f', 'editor')).toBe('needsModifier')
})

test('refuses Alt+F10, alone or starting a sequence, where the editor is concerned', () => {
  expect(bindingProblem('alt+f10', 'editor')).toBe('reserved')
  expect(bindingProblem('alt+f10 x', 'editor')).toBe('reserved')
  expect(bindingProblem('alt+f10 x', 'app')).toBe('reserved')
  expect(bindingProblem('alt+f10', 'list')).toBeNull()
  expect(bindingProblem('mod+alt+f10', 'editor')).toBeNull()
  expect(bindingProblem('mod+j alt+f10', 'editor')).toBeNull()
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

const pluginCommand = (id: string, bindings: string[]) => ({ id, context: 'app' as const, bindings })

test("drops the plugin bindings the app's commands already use, prefixes included", () => {
  const taken = [
    { id: 'palette.open', context: 'app' as const, bindings: ['mod+k'] },
    { id: 'nav.all', context: 'list' as const, bindings: ['g a'] },
  ]

  const kept = withoutTakenBindings(
    [pluginCommand('plugin.p.a', ['mod+k', 'mod+alt+k']), pluginCommand('plugin.p.b', ['g'])],
    taken
  )

  expect(kept.map((command) => command.bindings)).toEqual([['mod+alt+k'], []])
})

test('gives a binding two plugins want to the first one listed', () => {
  const kept = withoutTakenBindings(
    [pluginCommand('plugin.a.x', ['mod+alt+x']), pluginCommand('plugin.b.x', ['mod+alt+x'])],
    []
  )

  expect(kept.map((command) => command.bindings)).toEqual([['mod+alt+x'], []])
})

test('leaves out a sequence whose first key is a binding of its own', () => {
  const entries = ['mod+i x', 'mod+i', 'mod+k s', 'mod+ii'].map((binding) => ({ binding }))
  expect(withoutShadowedSequences(entries).map((entry) => entry.binding)).toEqual([
    'mod+i',
    'mod+k s',
    'mod+ii',
  ])
})
