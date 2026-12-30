import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { useNavigationStore } from '@/stores/navigation'
import { useShortcutsStore } from '@/stores/shortcuts'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import { testCodeMirror } from '@/test/plugins'
import { createPluginApi } from '@/plugins/api'
import { useCommands } from './useCommands'

beforeEach(startLibraryWithInbox)
afterEach(cleanUpLibraryTest)

test('lists app and editor commands under unique ids', () => {
  const { result } = withSetup(useCommands)
  const ids = result.all.value.map((command) => command.id)
  expect(new Set(ids).size).toBe(ids.length)
  expect(ids).toContain('palette.open')
  expect(ids).toContain('format.bold')
})

test('gives each command the bindings in effect', () => {
  const { result } = withSetup(useCommands)
  useShortcutsStore().setBindings('palette.open', ['mod+shift+p'])
  const palette = result.bound(result.all.value).find((command) => command.id === 'palette.open')
  expect(palette?.bindings).toEqual(['mod+shift+p'])
})

test('tells whether an app command can run now', () => {
  const { result } = withSetup(useCommands)
  const duplicate = result.app.value.find((command) => command.id === 'note.duplicate')
  const sidebar = result.app.value.find((command) => command.id === 'layout.toggleSidebar')
  if (!duplicate || !sidebar) throw new Error('missing commands')

  expect(result.isEnabled(duplicate)).toBe(false)
  useNavigationStore().openNoteId = 'n1'
  expect(result.isEnabled(duplicate)).toBe(true)
  expect(result.isEnabled(sidebar)).toBe(true)
})

test('lists a plugin command registered after the setup, with its own label', () => {
  const { result } = withSetup(useCommands)

  createPluginApi(
    { id: 'p', name: 'P', version: '1' },
    usePluginRegistryStore().host,
    testCodeMirror
  ).commands.register({
    id: 'go',
    label: 'Go',
    run: () => undefined,
  })

  const command = result.app.value.find((candidate) => candidate.id === 'plugin.p.go')
  expect(command?.text).toBe('Go')
  expect(result.all.value.some((candidate) => candidate.id === 'plugin.p.go')).toBe(true)
})

test("takes from CodeMirror's commands the keys the editor's and the app's always use", () => {
  const { result } = withSetup(useCommands)
  const bindingsOf = (id: string) =>
    result.bound(result.all.value).find((command) => command.id === id)?.bindings
  expect(bindingsOf('codemirror.selectParent')).toEqual([])
  expect(bindingsOf('codemirror.indentLess')).toEqual(['mod+['])

  useShortcutsStore().setBindings('format.italic', ['mod+alt+i'])
  useShortcutsStore().setBindings('layout.toggleList', ['mod+shift+l'])

  expect(bindingsOf('codemirror.selectParent')).toEqual(['mod+i'])
  expect(bindingsOf('codemirror.selectAllOccurrences')).toEqual([])
})

test('keeps the declared defaults of a command, whatever takes them', () => {
  const { result } = withSetup(useCommands)
  useShortcutsStore().setBindings('format.bold', ['mod+z'])

  expect(result.defaultsOf('codemirror.undo')).toEqual(['mod+z'])
  expect(result.defaultsOf('format.bold')).toEqual(['mod+b'])
  expect(result.defaultsOf('unknown')).toEqual([])
})
