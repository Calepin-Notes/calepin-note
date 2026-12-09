import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { shortcutContexts, type CommandInfo, type ShortcutContext } from '@/commands/types'
import { fuzzyFilter } from '@/helpers/fuzzy'
import { bindingProblem, defaultsConflict, findConflict, type ShortcutConflict } from '@/helpers/shortcuts'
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

  const commands = computed(() => bound(all))

  const groups = computed<ShortcutGroup[]>(() => {
    const matching = fuzzyFilter(commands.value, filter.value, (command) => t(command.label))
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
    return describeConflict(findConflict(binding, command, commands.value), 'shortcuts.conflict')
  }

  /** `message` (an i18n key) naming the command of the conflict, or `null`. */
  function describeConflict(conflict: ShortcutConflict | null, message: string): string | null {
    const other = conflict ? all.find((candidate) => candidate.id === conflict.commandId) : undefined
    if (!other) return null
    return t(message, {
      command: t(other.label),
      context: t(`shortcuts.contexts.${other.context}`),
    })
  }

  const defaultsOf = (id: string) => all.find((candidate) => candidate.id === id)

  /**
   * Why `command` cannot go back to its defaults, or `null`: another command
   * took one of its default keys meanwhile.
   */
  function resetProblem(id: string): string | null {
    const defaults = defaultsOf(id)
    if (!defaults) return null
    return describeConflict(defaultsConflict(defaults, commands.value), 'shortcuts.resetConflict')
  }

  function reset(id: string): void {
    const defaults = defaultsOf(id)
    if (defaults) shortcuts.reset(defaults, commands.value)
  }

  return {
    filter,
    groups,
    problemMessage,
    resetProblem,
    save: (id: string, binding: string) => shortcuts.setBindings(id, [binding]),
    disable: shortcuts.disable,
    reset,
    resetAll: shortcuts.resetAll,
  }
}
