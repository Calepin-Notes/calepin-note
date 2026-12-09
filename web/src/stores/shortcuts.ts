import { defineStore } from 'pinia'
import type { CommandInfo } from '@/commands/types'
import { useStoredRef } from '@/composables/useStoredRef'
import { preferenceKey } from '@/helpers/preferences'
import {
  defaultsConflict,
  parseShortcutOverrides,
  usableOverride,
  withOverride,
  type BoundCommand,
} from '@/helpers/shortcuts'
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

  /**
   * Bindings in effect for a command: the user's when still allowed in its
   * context (see `usableOverride`), otherwise its defaults.
   */
  function bindingsOf(command: CommandInfo): readonly string[] {
    return usableOverride(overrides.value, command) ?? command.bindings
  }

  function isCustomized(command: CommandInfo): boolean {
    return usableOverride(overrides.value, command) !== null
  }

  function setBindings(id: string, bindings: string[]): void {
    overrides.value = withOverride(overrides.value, id, bindings)
  }

  /**
   * Back to the command's defaults (`command.bindings`), unless another
   * command now uses one of them (`commands`: bindings in effect): restoring
   * would then give one key to two commands. Whether it was reset.
   */
  function reset(command: CommandInfo, commands: readonly BoundCommand[]): boolean {
    if (defaultsConflict(command, commands)) return false
    overrides.value = withOverride(overrides.value, command.id, null)
    return true
  }

  return {
    overrides,
    bindingsOf,
    isCustomized,
    setBindings,
    disable: (id: string) => setBindings(id, []),
    reset,
    resetAll: () => (overrides.value = {}),
  }
})
