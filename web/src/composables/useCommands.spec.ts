import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { useNavigationStore } from '@/stores/navigation'
import { useShortcutsStore } from '@/stores/shortcuts'
import { useCommands } from './useCommands'

beforeEach(startLibraryWithInbox)
afterEach(cleanUpLibraryTest)

test('lists app and editor commands under unique ids', () => {
  const { result } = withSetup(useCommands)
  const ids = result.all.map((command) => command.id)
  expect(new Set(ids).size).toBe(ids.length)
  expect(ids).toContain('palette.open')
  expect(ids).toContain('format.bold')
})

test('gives each command the bindings in effect', () => {
  const { result } = withSetup(useCommands)
  useShortcutsStore().setBindings('palette.open', ['mod+shift+p'])
  const palette = result.bound(result.all).find((command) => command.id === 'palette.open')
  expect(palette?.bindings).toEqual(['mod+shift+p'])
})

test('tells whether an app command can run now', () => {
  const { result } = withSetup(useCommands)
  const duplicate = result.app.find((command) => command.id === 'note.duplicate')
  const sidebar = result.app.find((command) => command.id === 'layout.toggleSidebar')
  if (!duplicate || !sidebar) throw new Error('missing commands')

  expect(result.isEnabled(duplicate)).toBe(false)
  useNavigationStore().openNoteId = 'n1'
  expect(result.isEnabled(duplicate)).toBe(true)
  expect(result.isEnabled(sidebar)).toBe(true)
})
