import { afterEach, expect, test } from 'vitest'
import { history, undo } from '@codemirror/commands'
import { findNext, openSearchPanel, searchPanelOpen } from '@codemirror/search'
import { EditorView, keymap, runScopeHandlers, type Command } from '@codemirror/view'
import { normalizeBinding } from '@/helpers/key_bindings'
import { messages } from '@/locales'
import { builtInCommandsOf, builtInKeymap, textEditingKeysOf, type BuiltInKeyChanges } from './built_in_keys'

const platforms = ['mac', 'win', 'linux'] as const

let view: EditorView | null = null
afterEach(() => view?.destroy())

function mountEditor(changes: Partial<BuiltInKeyChanges> = {}, own: { key: string; run: Command }[] = []) {
  view = new EditorView({
    doc: 'text',
    extensions: [
      history(),
      keymap.of(own),
      builtInKeymap({ customized: new Set(), bindings: [], ...changes }, 'linux'),
    ],
    parent: document.body,
  })
  view.dispatch({ changes: { from: 4, insert: '!' }, userEvent: 'input' })
  return view
}

const press = (target: EditorView, key: string) =>
  runScopeHandlers(target, new KeyboardEvent('keydown', { key, ctrlKey: true }), 'editor')

const bindingsOf = (name: string, platform: (typeof platforms)[number]) =>
  builtInCommandsOf(platform).find((command) => command.id === `codemirror.${name}`)?.bindings

test.each(platforms)('gives every command a unique id, a label and a key of CodeMirror (%s)', (platform) => {
  const commands = builtInCommandsOf(platform)
  const labels = messages.en.commands.codemirror as Record<string, string>

  expect(new Set(commands.map((command) => command.id)).size).toBe(commands.length)
  expect(Object.keys(labels).map((name) => `codemirror.${name}`)).toEqual(commands.map(({ id }) => id))
  expect(commands.filter((command) => command.bindings.length === 0)).toEqual([])
  expect(
    commands.flatMap((command) => command.bindings).filter((binding) => normalizeBinding(binding) !== binding)
  ).toEqual([])
})

test('follows the keys of each platform', () => {
  expect(bindingsOf('redo', 'mac')).toEqual(['mod+shift+z'])
  expect(bindingsOf('redo', 'win')).toEqual(['mod+y'])
  expect(bindingsOf('redo', 'linux')).toEqual(['mod+y', 'mod+shift+z'])
  expect(bindingsOf('selectLine', 'mac')).toEqual(['ctrl+l'])
  expect(bindingsOf('findPrevious', 'win')).toEqual(['shift+f3', 'mod+shift+g'])
})

test('keeps apart the keys that move or delete in the text', () => {
  const keys = textEditingKeysOf('mac')

  expect(keys).toEqual(expect.arrayContaining(['mod+arrowleft', 'alt+backspace', 'ctrl+a', 'mod+a']))
  expect(keys).not.toContain('mod+z')
  expect(keys).not.toContain('enter')
})

test("runs CodeMirror's keys", () => {
  const editor = mountEditor()

  expect(press(editor, 'z')).toBe(true)
  expect(editor.state.doc.toString()).toBe('text')
})

test('leaves out the keys of a customized command only', () => {
  const editor = mountEditor({ customized: new Set([undo]) })

  expect(press(editor, 'z')).toBe(false)
  expect(editor.state.doc.toString()).toBe('text!')
  press(editor, 'f')
  expect(searchPanelOpen(editor.state)).toBe(true)
})

test('keeps one of the two commands a key and its Shift variant run', () => {
  const editor = mountEditor({ customized: new Set([findNext]) })
  openSearchPanel(editor)
  const shifted = new KeyboardEvent('keydown', { key: 'G', keyCode: 71, ctrlKey: true, shiftKey: true })

  expect(press(editor, 'g')).toBe(false)
  expect(runScopeHandlers(editor, shifted, 'editor')).toBe(true)
})

test('gives up a key that starts a sequence of the user, which CodeMirror would refuse', () => {
  const editor = mountEditor({ bindings: ['mod+f x'] }, [{ key: 'Mod-f x', run: () => true }])

  expect(press(editor, 'f')).toBe(true)
  expect(searchPanelOpen(editor.state)).toBe(false)
  expect(press(editor, 'z')).toBe(true)
})
