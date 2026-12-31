import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { loadPluginCodeMirror } from '@/plugins/codemirror'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import { useShortcutsStore } from '@/stores/shortcuts'
import { useShortcutSettings } from './useShortcutSettings'

beforeEach(startLibraryWithInbox)
afterEach(cleanUpLibraryTest)

const commandOf = (settings: ReturnType<typeof useShortcutSettings>, id: string) => {
  const command = settings.groups.value.flatMap((group) => group.commands).find((item) => item.id === id)
  if (!command) throw new Error(`No command ${id}`)
  return command
}

test('groups every command by context, in context order', () => {
  const { result } = withSetup(useShortcutSettings)
  expect(result.groups.value.map((group) => group.context)).toEqual(['app', 'list', 'editor'])
  expect(commandOf(result, 'format.bold').context).toBe('editor')
})

test('filters by fuzzy search on the label and drops empty groups', () => {
  const { result } = withSetup(useShortcutSettings)
  result.filter.value = 'bold'
  expect(result.groups.value.map((group) => group.context)).toEqual(['editor'])

  result.filter.value = 'zzzz'
  expect(result.groups.value).toEqual([])
})

test('marks customized commands and shows the bindings in effect', () => {
  const { result } = withSetup(useShortcutSettings)
  result.save('format.bold', 'mod+shift+b')
  expect(commandOf(result, 'format.bold')).toMatchObject({ customized: true, bindings: ['mod+shift+b'] })
  expect(commandOf(result, 'format.italic').customized).toBe(false)
})

test('names the command already using a binding', () => {
  const { result } = withSetup(useShortcutSettings)
  expect(result.problemMessage(commandOf(result, 'format.bold'), 'mod+k')).toBe(
    'Already used by “Open the command palette” (Everywhere). Change or disable that one first.'
  )
  expect(result.problemMessage(commandOf(result, 'format.bold'), 'mod+shift+b')).toBeNull()
})

test('refuses an editor binding without Ctrl/Cmd or Alt', () => {
  const { result } = withSetup(useShortcutSettings)
  expect(result.problemMessage(commandOf(result, 'format.bold'), 'x')).toContain('needs Ctrl, ⌘ or Alt')
})

test('refuses a bare navigation key to start an app or list binding', () => {
  const { result } = withSetup(useShortcutSettings)
  expect(result.problemMessage(commandOf(result, 'note.duplicate'), 'enter')).toContain(
    'moves around or activates buttons'
  )
})

test('disables, resets one and resets every shortcut', () => {
  const { result } = withSetup(useShortcutSettings)
  const shortcuts = useShortcutsStore()
  result.disable('format.bold')
  result.save('format.italic', 'mod+shift+i')
  expect(commandOf(result, 'format.bold').bindings).toEqual([])

  result.reset('format.bold')
  expect(shortcuts.overrides).toEqual({ 'format.italic': ['mod+shift+i'] })
  result.resetAll()
  expect(shortcuts.overrides).toEqual({})
})

test("lists CodeMirror's own commands with the others of the editor", () => {
  const { result } = withSetup(useShortcutSettings)

  expect(commandOf(result, 'codemirror.undo')).toMatchObject({ context: 'editor', bindings: ['mod+z'] })
  expect(commandOf(result, 'codemirror.selectNextOccurrence').bindings).toEqual(['mod+d'])
})

test('names the built-in command already using a binding, and frees it once disabled', () => {
  const { result } = withSetup(useShortcutSettings)
  expect(result.problemMessage(commandOf(result, 'format.bold'), 'mod+f')).toContain(
    'Already used by “Find and replace in the note” (Editor)'
  )

  result.disable('codemirror.find')

  expect(result.problemMessage(commandOf(result, 'format.bold'), 'mod+f')).toBeNull()
})

test('checks a built-in command like any other', () => {
  const { result } = withSetup(useShortcutSettings)
  const undo = commandOf(result, 'codemirror.undo')

  expect(result.problemMessage(undo, 'mod+b')).toContain('Already used by “Bold”')
  expect(result.problemMessage(undo, 'z')).toContain('needs Ctrl, ⌘ or Alt')
  expect(result.problemMessage(undo, 'mod+alt+z')).toBeNull()
})

test('refuses the keys that move or delete in the text, where the shortcut would work', () => {
  const { result } = withSetup(useShortcutSettings)

  expect(result.problemMessage(commandOf(result, 'format.bold'), 'mod+backspace')).toContain('deletes text')
  expect(result.problemMessage(commandOf(result, 'palette.open'), 'mod+arrowleft')).toContain('deletes text')
  expect(result.problemMessage(commandOf(result, 'note.duplicate'), 'mod+arrowleft')).toBeNull()
})

test('accepts the key a command already has', () => {
  const { result } = withSetup(useShortcutSettings)

  expect(result.problemMessage(commandOf(result, 'history.back'), 'mod+[')).toBeNull()
})

test('names the command that took the default key of a changed one, until it leaves it', () => {
  const { result } = withSetup(useShortcutSettings)
  result.save('format.italic', 'mod+alt+y')
  expect(result.resetProblem(commandOf(result, 'format.italic'))).toBeNull()

  result.save('format.bold', 'mod+i x')
  expect(result.resetProblem(commandOf(result, 'format.italic'))).toBe(
    'The default shortcut is already used by “Bold” (Editor). Change or disable that one first.'
  )

  result.disable('format.bold')
  expect(result.resetProblem(commandOf(result, 'format.italic'))).toBeNull()
})

test('names the command that took the default key of a built-in one', () => {
  const { result } = withSetup(useShortcutSettings)
  result.save('codemirror.undo', 'mod+alt+z')
  result.save('format.bold', 'mod+z')

  expect(result.resetProblem(commandOf(result, 'codemirror.undo'))).toContain('already used by “Bold”')
})

test("restores a built-in command whose key is another command's by default", () => {
  const { result } = withSetup(useShortcutSettings)
  result.save('codemirror.selectParent', 'mod+alt+y')

  expect(result.resetProblem(commandOf(result, 'codemirror.selectParent'))).toBeNull()
})

test('refuses the key of the editor toolbars, alone or starting a sequence', () => {
  const { result } = withSetup(useShortcutSettings)

  for (const binding of ['alt+f10', 'alt+f10 x']) {
    expect(result.problemMessage(commandOf(result, 'format.bold'), binding)).toContain('toolbars')
    expect(result.problemMessage(commandOf(result, 'palette.open'), binding)).toContain('toolbars')
  }
})

test('shows the default shortcut in place of a saved one that starts with Alt+F10', () => {
  useShortcutsStore().setBindings('format.bold', ['alt+f10 x'])
  const { result } = withSetup(useShortcutSettings)

  expect(commandOf(result, 'format.bold')).toMatchObject({ customized: false, bindings: ['mod+b'] })
})

/** A plugin whose editor extension binds these keys, in CodeMirror's notation. */
async function addPluginKeys(...keys: string[]): Promise<void> {
  const { view } = await loadPluginCodeMirror()
  usePluginRegistryStore().host.addEditorExtension(
    { id: 'p', name: 'Highlighter' },
    view.keymap.of(keys.map((key) => ({ key, run: () => true })))
  )
}

test('warns that a shortcut wins over the key of a plugin, without refusing it', async () => {
  await addPluginKeys('Mod-Alt-h')
  const { result } = withSetup(useShortcutSettings)
  const bold = commandOf(result, 'format.bold')

  for (const binding of ['mod+alt+h', 'mod+alt+h x']) {
    expect(result.problemMessage(bold, binding)).toBeNull()
    expect(result.pluginWarning(bold, binding)).toBe(
      "Conflict with the plugin “Highlighter”, which uses Ctrl+Alt+H in the editor: your shortcut wins, the plugin's key does nothing there."
    )
  }
  expect(result.pluginWarning(bold, 'mod+alt+y')).toBeNull()
})

test('warns about a plugin sequence that starts with a default shortcut', async () => {
  await addPluginKeys('Mod-b x')
  const { result } = withSetup(useShortcutSettings)

  expect(result.pluginWarning(commandOf(result, 'format.bold'), 'mod+b')).toContain('Ctrl+B X')
})

test('has no warning where the editor leaves the key to the plugin', async () => {
  await addPluginKeys('Alt-h', 'Mod-Alt-h')
  const { result } = withSetup(useShortcutSettings)

  expect(result.pluginWarning(commandOf(result, 'note.duplicate'), 'mod+alt+h')).toBeNull()
  expect(result.pluginWarning(commandOf(result, 'palette.open'), 'alt+h')).toBeNull()
  expect(result.pluginWarning(commandOf(result, 'palette.open'), 'mod+alt+h')).not.toBeNull()
})
