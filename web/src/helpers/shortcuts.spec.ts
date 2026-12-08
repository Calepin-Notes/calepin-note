import { expect, test } from 'vitest'
import {
  bindingsClash,
  contextsOverlap,
  dispatchEntries,
  findConflict,
  parseShortcutOverrides,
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
  const raw = JSON.stringify({ a: ['Mod+Shift+D'], b: [], c: ['ctrl+x'], d: 'mod+d', e: [3] })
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
