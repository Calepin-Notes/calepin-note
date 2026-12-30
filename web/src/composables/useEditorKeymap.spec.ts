import { afterEach, beforeEach, expect, test } from 'vitest'
import { undo } from '@codemirror/commands'
import { EditorState } from '@codemirror/state'
import { EditorView, runScopeHandlers } from '@codemirror/view'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { shortcutsExtension } from '@/editor/setup'
import { urlPaste } from '@/editor/url_paste'
import { useShortcutsStore } from '@/stores/shortcuts'
import { useEditorKeymap } from './useEditorKeymap'

beforeEach(startLibraryWithInbox)
afterEach(cleanUpLibraryTest)

test('claims the app shortcuts holding Ctrl/Cmd, then binds the editor commands', () => {
  const { result } = withSetup(useEditorKeymap)
  const keys = result.value.bindings.map((binding) => binding.key)
  expect(keys).toContain('Mod-k')
  expect(keys).toContain('Mod-b')
  expect(keys).not.toContain('g a')
  expect(keys.indexOf('Mod-k')).toBeLessThan(keys.indexOf('Mod-b'))
})

test('follows the user changes', () => {
  const { result } = withSetup(useEditorKeymap)
  useShortcutsStore().setBindings('format.bold', ['mod+shift+b'])
  useShortcutsStore().disable('palette.open')
  const keys = result.value.bindings.map((binding) => binding.key)
  expect(keys).toContain('Mod-Shift-b')
  expect(keys).not.toContain('Mod-b')
  expect(keys).not.toContain('Mod-k')
})

test('claims Mod-[ only while there is history to go back through', () => {
  const { result } = withSetup(useEditorKeymap)
  const back = result.value.bindings.find((binding) => binding.key === 'Mod-[')
  const view = { state: EditorState.create({ doc: '' }), dispatch: () => undefined } as never

  expect(back?.run?.(view)).toBe(false)
})

test('gives a built-in command its new key and takes its own away', () => {
  const { result } = withSetup(useEditorKeymap)
  expect(result.value.builtIn.customized.size).toBe(0)

  useShortcutsStore().setBindings('codemirror.undo', ['mod+alt+z'])

  expect(result.value.bindings.find((binding) => binding.key === 'Mod-Alt-z')?.run).toBe(undo)
  expect([...result.value.builtIn.customized]).toEqual([undo])
})

test('leaves a disabled built-in command without a key', () => {
  const { result } = withSetup(useEditorKeymap)

  useShortcutsStore().disable('codemirror.undo')

  expect(result.value.bindings.some((binding) => binding.run === undo)).toBe(false)
  expect(result.value.builtIn.customized.has(undo)).toBe(true)
})

/** Presses Ctrl + a key in an editor that has the keymap in effect. */
function press(keys: ReturnType<typeof useEditorKeymap>['value'], key: string, doc = 'text') {
  const view = new EditorView({
    doc,
    selection: { anchor: 0, head: doc.length },
    extensions: [shortcutsExtension(keys), urlPaste()],
    parent: document.body,
  })
  runScopeHandlers(view, new KeyboardEvent('keydown', { key, ctrlKey: true }), 'editor')
  const text = view.state.doc.toString()
  view.destroy()
  return text
}

test('keeps the editor keys working when a saved sequence starts with the key of another command', () => {
  const { result } = withSetup(useEditorKeymap)
  useShortcutsStore().setBindings('format.bold', ['mod+i x'])

  expect(press(result.value, 'i')).toBe('*text*')
  expect(result.value.bindings.map((binding) => binding.key)).not.toContain('Mod-i x')
})

test('keeps the editor keys working when a saved sequence starts with a key of the app', () => {
  const { result } = withSetup(useEditorKeymap)
  useShortcutsStore().setBindings('format.bold', ['mod+k x'])

  expect(press(result.value, 'i')).toBe('*text*')
})

test('has no key that is also the start of a sequence once every default is restored', () => {
  const { result } = withSetup(useEditorKeymap)
  useShortcutsStore().setBindings('format.italic', ['mod+alt+y'])
  useShortcutsStore().setBindings('format.bold', ['mod+i x'])
  useShortcutsStore().resetAll()

  expect(press(result.value, 'b')).toBe('**text**')
  expect(press(result.value, 'i')).toBe('*text*')
})

test('keeps the editor keys working when a saved sequence starts with Alt+F10', () => {
  useShortcutsStore().setBindings('format.bold', ['alt+f10 x'])
  const { result } = withSetup(useEditorKeymap)

  expect(press(result.value, 'i')).toBe('*text*')
  expect(press(result.value, 'b')).toBe('**text**')
})
