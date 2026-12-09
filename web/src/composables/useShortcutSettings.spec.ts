import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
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

test('refuses a key kept for editing or the browser', () => {
  const { result } = withSetup(useShortcutSettings)
  expect(result.problemMessage(commandOf(result, 'format.bold'), 'mod+c')).toContain('kept for editing')
})

test('says why a command cannot go back to a default another command took', () => {
  const { result } = withSetup(useShortcutSettings)
  result.save('note.duplicate', 'g d')
  result.save('view.trash', 'mod+d')

  expect(result.resetProblem('note.duplicate')).toBe(
    'Cannot restore: its default shortcut is now used by “Go to the trash” (Everywhere). Change or disable that one first.'
  )
})

test('does not restore a default another command took', () => {
  const { result } = withSetup(useShortcutSettings)
  result.save('note.duplicate', 'g d')
  result.save('view.trash', 'mod+d')

  result.reset('note.duplicate')

  expect(commandOf(result, 'note.duplicate').bindings).toEqual(['g d'])
})

test('has no reset problem while the defaults are free', () => {
  const { result } = withSetup(useShortcutSettings)
  result.save('note.duplicate', 'g d')

  expect(result.resetProblem('note.duplicate')).toBeNull()
})
