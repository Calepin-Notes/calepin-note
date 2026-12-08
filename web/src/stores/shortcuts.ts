import { defineStore } from 'pinia'
import type { CommandInfo } from '@/commands/types'
import { useStoredRef } from '@/composables/useStoredRef'
import { preferenceKey } from '@/helpers/preferences'
import { parseShortcutOverrides, withOverride } from '@/helpers/shortcuts'
import { useLibraryStore } from './library'

/**
 * Custom shortcuts (SPEC §8.9), kept on this device for each user like the
 * other display preferences: changed, disabled or reset per command.
 */
export const useShortcutsStore = defineStore('shortcuts', () => {
  const library = useLibraryStore()
  const overrides = useStoredRef(
    () => preferenceKey(library.userId, 'shortcuts.overrides'),
    parseShortcutOverrides
  )

  /** Bindings in effect for a command: the user's, otherwise its defaults. */
  function bindingsOf(command: CommandInfo): readonly string[] {
    return overrides.value[command.id] ?? command.bindings
  }

  function isCustomized(id: string): boolean {
    return id in overrides.value
  }

  function setBindings(id: string, bindings: string[]): void {
    overrides.value = withOverride(overrides.value, id, bindings)
  }

  return {
    overrides,
    bindingsOf,
    isCustomized,
    setBindings,
    disable: (id: string) => setBindings(id, []),
    reset: (id: string) => (overrides.value = withOverride(overrides.value, id, null)),
    resetAll: () => (overrides.value = {}),
  }
})
