import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { CommandInfo } from '@/commands/types'
import { useShortcutsStore } from '@/stores/shortcuts'
import { useBindingHint } from './useBindingHint'

const commands: CommandInfo[] = [
  { id: 'format.bold', label: 'bold', context: 'editor', bindings: ['mod+b', 'mod+shift+b'] },
  { id: 'editor.outline', label: 'outline', context: 'app', bindings: [] },
]

beforeEach(() => setActivePinia(createPinia()))

test('gives the first keys of a command, and nothing without one', () => {
  const keysOf = useBindingHint(commands)

  expect(keysOf('format.bold')).toBe('mod+b')
  expect(keysOf('editor.outline')).toBeUndefined()
  expect(keysOf('unknown')).toBeUndefined()
})

test('follows the keys the user chose, and a shortcut they turned off', () => {
  const keysOf = useBindingHint(commands)

  useShortcutsStore().setBindings('format.bold', ['mod+shift+y'])
  expect(keysOf('format.bold')).toBe('mod+shift+y')

  useShortcutsStore().disable('format.bold')
  expect(keysOf('format.bold')).toBeUndefined()
})
