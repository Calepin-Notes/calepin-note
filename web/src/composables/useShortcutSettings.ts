import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { shortcutContexts, type CommandInfo, type ShortcutContext } from '@/commands/types'
import { commandLabel } from '@/helpers/command_label'
import { fuzzyFilter } from '@/helpers/fuzzy'
import { textEditingKeys } from '@/editor/built_in_keys'
import { bindingProblem, bindingsClash, contextsOverlap, findConflict } from '@/helpers/shortcuts'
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
   * not use in its context, one that moves or deletes in the text, or the
   * command that already uses it. The key it already has is no problem.
   */
  function problemMessage(command: CommandInfo, binding: string): string | null {
    if (command.bindings.includes(binding)) return null
    const problem = bindingProblem(binding, command.context) ?? textEditingProblem(command, binding)
    return problem ? t(`shortcuts.problems.${problem}`) : conflictMessage(command, binding)
  }

  /** Keys of the text itself (Ctrl+←, ⌥⌫…), which no command may take while typing. */
  function textEditingProblem(command: CommandInfo, binding: string): 'textEditing' | null {
    if (!contextsOverlap(command.context, 'editor')) return null
    return textEditingKeys.some((key) => bindingsClash(key, binding)) ? 'textEditing' : null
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
