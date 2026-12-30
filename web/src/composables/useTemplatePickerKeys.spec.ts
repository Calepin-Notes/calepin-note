import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { useShortcutsStore } from '@/stores/shortcuts'
import { useTemplatePickerKeys } from './useTemplatePickerKeys'

beforeEach(startLibraryWithInbox)
afterEach(cleanUpLibraryTest)

test('tells the default keys, then those the user chose, then none', () => {
  const { result } = withSetup(useTemplatePickerKeys)
  const shortcuts = useShortcutsStore()
  expect(result.value).toBe('Ctrl+T or Ctrl+Alt+T')

  shortcuts.setBindings('template.new', ['mod+shift+y'])
  expect(result.value).toBe('Ctrl+Shift+Y')

  shortcuts.disable('template.new')
  expect(result.value).toBe('')
})
