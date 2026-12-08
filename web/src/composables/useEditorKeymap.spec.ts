import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { useShortcutsStore } from '@/stores/shortcuts'
import { useEditorKeymap } from './useEditorKeymap'

beforeEach(startLibraryWithInbox)
afterEach(cleanUpLibraryTest)

test('claims the app shortcuts holding Ctrl/Cmd, then binds the editor commands', () => {
  const { result } = withSetup(useEditorKeymap)
  const keys = result.value.map((binding) => binding.key)
  expect(keys).toContain('Mod-k')
  expect(keys).toContain('Mod-b')
  expect(keys).not.toContain('g a')
  expect(keys.indexOf('Mod-k')).toBeLessThan(keys.indexOf('Mod-b'))
})

test('follows the user changes', () => {
  const { result } = withSetup(useEditorKeymap)
  useShortcutsStore().setBindings('format.bold', ['mod+shift+b'])
  useShortcutsStore().disable('palette.open')
  const keys = result.value.map((binding) => binding.key)
  expect(keys).toContain('Mod-Shift-b')
  expect(keys).not.toContain('Mod-b')
  expect(keys).not.toContain('Mod-k')
})
