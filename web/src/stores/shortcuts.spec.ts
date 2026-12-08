import { afterEach, beforeEach, expect, test } from 'vitest'
import { nextTick } from 'vue'
import { TEST_USER_ID } from '@/db/test_database'
import { startTestLibrary } from '@/test/library'
import type { CommandInfo } from '@/commands/types'
import { useLibraryStore } from './library'
import { useShortcutsStore } from './shortcuts'

const duplicate: CommandInfo = { id: 'note.duplicate', label: 'x', context: 'list', bindings: ['mod+d'] }

beforeEach(async () => {
  localStorage.clear()
  await startTestLibrary()
})
afterEach(() => useLibraryStore().stop())

test('uses the default bindings until the user changes them', () => {
  const shortcuts = useShortcutsStore()
  expect(shortcuts.bindingsOf(duplicate)).toEqual(['mod+d'])
  expect(shortcuts.isCustomized('note.duplicate')).toBe(false)
})

test('changes, disables and resets a command, kept per user on this device', async () => {
  const shortcuts = useShortcutsStore()

  shortcuts.setBindings('note.duplicate', ['g d'])
  await nextTick()
  expect(shortcuts.bindingsOf(duplicate)).toEqual(['g d'])
  expect(JSON.parse(localStorage.getItem(`shortcuts.overrides.${TEST_USER_ID}`) ?? '{}')).toEqual({
    'note.duplicate': ['g d'],
  })

  shortcuts.disable('note.duplicate')
  expect(shortcuts.bindingsOf(duplicate)).toEqual([])

  shortcuts.reset('note.duplicate')
  expect(shortcuts.bindingsOf(duplicate)).toEqual(['mod+d'])
})

test('restores every default at once', () => {
  const shortcuts = useShortcutsStore()
  shortcuts.disable('note.duplicate')
  shortcuts.resetAll()
  expect(shortcuts.overrides).toEqual({})
})
