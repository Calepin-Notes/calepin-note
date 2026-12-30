import { expect, test } from 'vitest'
import { EditorSelection, EditorState } from '@codemirror/state'
import { normalizeBinding } from '@/helpers/key_bindings'
import { messages } from '@/locales'
import { editorCommands, editorKeys, type EditorKeymapSource } from './editor_commands'

const editorKeyBindings = (source: EditorKeymapSource) => editorKeys(source).bindings

const defaults = {
  customizedBuiltIns: [],
  bindingsOf: (command: { bindings: readonly string[] }) => command.bindings,
  locale: () => 'en',
}

test('has unique ids, translated labels and valid default bindings', () => {
  const ids = editorCommands.map((command) => command.id)
  expect(new Set(ids).size).toBe(ids.length)
  const labelOf = (key: string) =>
    key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], messages.en)
  expect(editorCommands.every((command) => typeof labelOf(command.label) === 'string')).toBe(true)
  expect(editorCommands.flatMap((command) => command.bindings).every((b) => normalizeBinding(b) === b)).toBe(
    true
  )
})

test('binds the editor commands in CodeMirror notation', () => {
  const keys = editorKeyBindings({ ...defaults, appCommands: [] }).map((binding) => binding.key)
  expect(keys).toEqual(['Mod-b', 'Mod-i', 'Mod-Alt-j', 'Mod-Alt-s', 'Mod-Alt-u', 'Mod-Alt-a'])
})

test('uses the user bindings and leaves out disabled commands', () => {
  const bindingsOf = (command: { id: string; bindings: readonly string[] }) =>
    ({ 'format.bold': ['mod+shift+b'], 'format.italic': [] })[command.id] ?? command.bindings
  const keys = editorKeyBindings({ ...defaults, bindingsOf, appCommands: [] }).map((binding) => binding.key)
  expect(keys.slice(0, 2)).toEqual(['Mod-Shift-b', 'Mod-Alt-j'])
})

const app = (bindings: string[], enabled = true) => ({ bindings, enabled: () => enabled })

test('claims app shortcuts with Ctrl/Cmd ahead of the editor, leaving plain sequences to typing', () => {
  const bindings = editorKeyBindings({ ...defaults, appCommands: [app(['mod+k', 'g a'])] })
  expect(bindings[0]?.key).toBe('Mod-k')
  expect(bindings.some((binding) => binding.key === 'g a')).toBe(false)
})

test('claims the key of an app command that can run, for the app to run it', () => {
  const [back] = editorKeyBindings({ ...defaults, appCommands: [app(['mod+['])] })
  const state = EditorState.create({ doc: 'line' })
  expect(back?.key).toBe('Mod-[')
  expect(back?.run?.({ state, dispatch: () => undefined } as never)).toBe(true)
})

test('leaves the key to CodeMirror while the app command cannot run (Mod-[ indents)', () => {
  const [back] = editorKeyBindings({ ...defaults, appCommands: [app(['mod+['], false)] })
  const state = EditorState.create({ doc: 'line' })
  expect(back?.run?.({ state, dispatch: () => undefined } as never)).toBe(false)
})

test('runs the bound command on the editor', () => {
  const bold = editorKeyBindings({ ...defaults, appCommands: [] })[0]
  let state = EditorState.create({ doc: 'word', selection: EditorSelection.single(0, 4) })
  const ran = bold?.run?.({ state, dispatch: (tr: { state: EditorState }) => (state = tr.state) } as never)
  expect(ran).toBe(true)
  expect(state.doc.toString()).toBe('**word**')
})
