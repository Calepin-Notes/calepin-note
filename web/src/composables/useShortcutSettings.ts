import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { shortcutContexts, type CommandInfo, type ShortcutContext } from '@/commands/types'
import { commandLabel } from '@/helpers/command_label'
import { fuzzyFilter } from '@/helpers/fuzzy'
import { bindingProblem, findConflict } from '@/helpers/shortcuts'
import { useShortcutsStore } from '@/stores/shortcuts'
import { useCommands } from './useCommands'

export interface ShortcutGroup {
  context: ShortcutContext
  commands: (CommandInfo & { customized: boolean })[]
}

/**
 * The shortcut list of the settings (SPEC §8.9): every command grouped by
 * context, filtered by fuzzy search, and the checks before changing one.
 */
export function useShortcutSettings() {
  const { t } = useI18n()
  const shortcuts = useShortcutsStore()
  const { all, bound } = useCommands()
  const filter = ref('')

  const commands = computed(() => bound(all.value))

  const groups = computed<ShortcutGroup[]>(() => {
    const matching = fuzzyFilter(commands.value, filter.value, (command) => commandLabel(command, t))
    return shortcutContexts
      .map((context) => ({
        context,
        commands: matching
          .filter((command) => command.context === context)
          .map((command) => ({ ...command, customized: shortcuts.isCustomized(command) })),
      }))
      .filter((group) => group.commands.length > 0)
  })

  /**
   * Why `binding` cannot be saved for `command`, or `null`: a key it may
   * not use in its context, or the command that already uses it.
   */
  function problemMessage(command: CommandInfo, binding: string): string | null {
    const problem = bindingProblem(binding, command.context)
    return problem ? t(`shortcuts.problems.${problem}`) : conflictMessage(command, binding)
  }

  /** Message naming the command that already uses `binding`, or `null`. */
  function conflictMessage(command: CommandInfo, binding: string): string | null {
    const conflict = findConflict(binding, command, commands.value)
    const other = conflict ? all.value.find((candidate) => candidate.id === conflict.commandId) : undefined
    if (!other) return null
    return t('shortcuts.conflict', {
      command: commandLabel(other, t),
      context: t(`shortcuts.contexts.${other.context}`),
    })
  }

  return {
    filter,
    groups,
    problemMessage,
    save: (id: string, binding: string) => shortcuts.setBindings(id, [binding]),
    disable: shortcuts.disable,
    reset: shortcuts.reset,
    resetAll: shortcuts.resetAll,
  }
}
