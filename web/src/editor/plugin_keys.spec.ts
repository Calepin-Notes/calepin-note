import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import type { Extension } from '@codemirror/state'
import { EditorView, keymap, runScopeHandlers, type KeyBinding } from '@codemirror/view'
import { messages } from '@/locales'
import type { PluginCodeMirror } from '@/plugins/api'
import { loadPluginCodeMirror } from '@/plugins/codemirror'
import type { CommandInfo } from '@/commands/types'
import { editorKeys } from './editor_commands'
import { keysOfExtension } from './plugin_keys'
import { compartments, editorExtensions, shortcutsExtension } from './setup'

let codemirror: PluginCodeMirror
let view: EditorView | null = null

beforeAll(async () => {
  codemirror = await loadPluginCodeMirror()
})

afterEach(() => {
  view?.destroy()
  view = null
})

/** The editor's keys, some commands given other bindings by the user. */
function keysWith(custom: Record<string, string[]> = {}) {
  return editorKeys({
    bindingsOf: (command: CommandInfo) => custom[command.id] ?? command.bindings,
    locale: () => 'en',
    appCommands: [{ bindings: ['mod+k'], enabled: () => true }],
    customizedBuiltIns: [],
  })
}

/** The whole note editor, "text" selected, with the extensions of plugins. */
function openEditor(pluginExtensions: Extension[], custom?: Record<string, string[]>): EditorView {
  view = new EditorView({
    doc: 'text',
    selection: { anchor: 0, head: 4 },
    extensions: editorExtensions(
      {
        labels: { ...messages.en.editor, createNote: (title: string) => title } as never,
        ariaLabel: 'Content',
        links: { notes: () => [], body: async () => '', create: () => null, untitled: () => '' },
        keys: keysWith(custom),
        onUpdate: () => undefined,
        pluginExtensions,
      },
      { readOnly: false, lineNumbers: false, wrap: 'smart' }
    ),
    parent: document.body,
  })
  return view
}

/** Presses Ctrl + a key (the tests run as on Linux: `Mod-` is Ctrl). */
function press(target: EditorView, key: string, more: KeyboardEventInit = {}): boolean {
  return runScopeHandlers(target, new KeyboardEvent('keydown', { key, ctrlKey: true, ...more }), 'editor')
}

const pluginKeymap = (...bindings: KeyBinding[]) => codemirror.view.keymap.of(bindings)

test('a plugin key that starts a sequence of the user leaves the editor keys working', () => {
  const run = vi.fn(() => true)
  const editor = openEditor([pluginKeymap({ key: 'Mod-Alt-h', run })], { 'format.bold': ['mod+alt+h x'] })

  press(editor, 'i')
  expect(editor.state.doc.toString()).toBe('*text*')
  press(editor, 'h', { altKey: true })
  press(editor, 'x', { ctrlKey: false })

  expect(run).not.toHaveBeenCalled()
  expect(editor.state.doc.toString()).toBe('***text***')
})

test('a plugin sequence that starts with a key of the editor leaves the editor keys working', () => {
  const run = vi.fn(() => true)
  const editor = openEditor([pluginKeymap({ key: 'Mod-b x', run })])

  press(editor, 'b')
  expect(editor.state.doc.toString()).toBe('**text**')
  press(editor, 'x', { ctrlKey: false })

  expect(run).not.toHaveBeenCalled()
})

test.each([
  ['built in CodeMirror', 'Mod-z x'],
  ['of the text itself', 'Mod-Backspace x'],
  ['without a modifier', 'Escape x'],
  ['leading to the toolbars', 'Alt-F10 x'],
])('a plugin sequence that starts with a key %s leaves the editor keys working', (_, key) => {
  const editor = openEditor([pluginKeymap({ key, run: () => true })])

  press(editor, 'b')

  expect(editor.state.doc.toString()).toBe('**text**')
})

test('keys of two plugins that exclude each other leave the editor keys working', () => {
  const run = vi.fn(() => true)
  const editor = openEditor([
    pluginKeymap({ key: 'Mod-Alt-h x', run: () => true }),
    pluginKeymap({ key: 'Mod-Alt-h', run }),
  ])

  press(editor, 'b')
  press(editor, 'h', { altKey: true })

  expect(editor.state.doc.toString()).toBe('**text**')
  expect(run).toHaveBeenCalledTimes(1)
})

test('the shortcut wins over the same key of a plugin, whatever its precedence', () => {
  const run = vi.fn(() => true)
  const { Prec } = codemirror.state
  const editor = openEditor([Prec.highest(pluginKeymap({ key: 'Ctrl-b', run }))])

  press(editor, 'b')

  expect(run).not.toHaveBeenCalled()
  expect(editor.state.doc.toString()).toBe('**text**')
})

test('a plugin still handles its own keys and those that are no shortcut', () => {
  const own = vi.fn(() => true)
  const tab = vi.fn(() => true)
  const { Prec } = codemirror.state
  const editor = openEditor([
    pluginKeymap({ key: 'Mod-Alt-h y', run: own }),
    Prec.highest(pluginKeymap({ key: 'Tab', run: tab })),
  ])

  press(editor, 'h', { altKey: true })
  press(editor, 'y', { ctrlKey: false })
  press(editor, 'Tab', { ctrlKey: false })

  expect(own).toHaveBeenCalledTimes(1)
  expect(tab).toHaveBeenCalledTimes(1)
})

test('a plugin key gives way to a shortcut changed while the editor is open, then comes back', () => {
  const run = vi.fn(() => true)
  const editor = openEditor([pluginKeymap({ key: 'Mod-Alt-h', run })])
  const changeTo = (custom?: Record<string, string[]>) =>
    editor.dispatch({ effects: compartments.shortcuts.reconfigure(shortcutsExtension(keysWith(custom))) })

  changeTo({ 'format.bold': ['mod+alt+h'] })
  press(editor, 'h', { altKey: true })
  expect(run).not.toHaveBeenCalled()
  expect(editor.state.doc.toString()).toBe('**text**')

  changeTo()
  press(editor, 'h', { altKey: true })
  expect(run).toHaveBeenCalledTimes(1)
})

test('only the Shift half of a plugin binding is left out when only it is taken', () => {
  const run = vi.fn(() => true)
  const shift = vi.fn(() => true)
  const editor = openEditor([pluginKeymap({ key: 'Mod-Alt-h', run, shift })], {
    'format.bold': ['mod+alt+shift+h'],
  })

  press(editor, 'H', { altKey: true, shiftKey: true, keyCode: 72 })
  expect(editor.state.doc.toString()).toBe('**text**')
  press(editor, 'h', { altKey: true })

  expect(shift).not.toHaveBeenCalled()
  expect(run).toHaveBeenCalledTimes(1)
})

test('keys a plugin computes from the state are held to the same rule', () => {
  const { StateField } = codemirror.state
  const field = StateField.define({ create: () => 'Mod-b x', update: (value) => value })
  const editor = openEditor([
    field,
    codemirror.view.keymap.from(field, (key) => [{ key, run: () => true }]),
    codemirror.view.keymap.compute([field], (state) => [{ key: state.field(field), run: () => true }]),
  ])

  press(editor, 'b')

  expect(editor.state.doc.toString()).toBe('**text**')
})

test('a key CodeMirror cannot read is left out, the handlers of any key are kept', () => {
  const any = vi.fn(() => false)
  const editor = openEditor([pluginKeymap({ key: 'Foo-b', run: () => true }, { any })])

  press(editor, 'b')
  press(editor, 'q')

  expect(editor.state.doc.toString()).toBe('**text**')
  expect(any).toHaveBeenCalled()
})

test('a plugin reads the keys of the editor through its keymap', () => {
  const editor = openEditor([])

  expect(editor.state.facet(codemirror.view.keymap)).toBe(editor.state.facet(keymap))
})

test('lists the keys an extension asks for, each once', () => {
  const extension = [pluginKeymap({ key: 'Mod-Alt-h x', run: () => true, shift: () => true })]

  expect(keysOfExtension([extension, pluginKeymap({ key: 'Ctrl-Alt-h x' })])).toEqual([
    'mod+alt+h x',
    'mod+alt+shift+h x',
  ])
  expect(keysOfExtension(EditorView.lineWrapping)).toEqual([])
})
