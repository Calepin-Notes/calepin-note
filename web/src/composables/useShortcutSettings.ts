import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { shortcutContexts, type CommandInfo, type ShortcutContext } from '@/commands/types'
import { commandLabel } from '@/helpers/command_label'
import { fuzzyFilter } from '@/helpers/fuzzy'
import { startsWithModKey } from '@/helpers/key_bindings'
import { formatBinding, isApplePlatform } from '@/helpers/key_display'
import { textEditingKeys } from '@/editor/built_in_keys'
import { keysOfExtension } from '@/editor/plugin_keys'
import {
  bindingProblem,
  bindingsClash,
  contextsOverlap,
  findConflict,
  type ShortcutConflict,
} from '@/helpers/shortcuts'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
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
  const plugins = usePluginRegistryStore()
  const { all, bound, defaultsOf } = useCommands()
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
    return conflict && t('shortcuts.conflict', namesOf(conflict))
  }

  /**
   * Why the default shortcut of `command` cannot be restored, or `null`:
   * the user gave its keys, or a sequence starting with them, to another
   * command. Defaults alone never get in the way of each other.
   */
  function resetProblem(command: CommandInfo): string | null {
    const changed = commands.value.filter(shortcuts.isCustomized)
    const conflict = defaultsOf(command.id)
      .map((binding) => findConflict(binding, command, changed))
      .find((found) => found !== null)
    return conflict ? t('shortcuts.resetConflict', namesOf(conflict)) : null
  }

  /** Keys the extensions of the plugins ask for in the editor (desktop app, #487). */
  const pluginKeys = computed(() =>
    plugins.editorExtensions.flatMap(({ owner, extension }) =>
      (plugins.call(owner, () => keysOfExtension(extension)) ?? []).map((binding) => ({
        plugin: owner.name,
        binding,
      }))
    )
  )

  /**
   * Which keys of the plugins `binding` takes from them in the editor, or
   * `null`: a warning, never a refusal, the user's shortcuts win. An app
   * shortcut without Ctrl/Cmd is left to the text, hence to the plugins.
   */
  function pluginWarning(command: CommandInfo, binding: string): string | null {
    const inEditor = command.context === 'editor' || (command.context === 'app' && startsWithModKey(binding))
    const taken = inEditor ? pluginKeys.value.filter((key) => bindingsClash(key.binding, binding)) : []
    const apple = isApplePlatform(navigator)
    const messages = taken.map((key) =>
      t('shortcuts.pluginConflict', { plugin: key.plugin, key: formatBinding(key.binding, apple).join(' ') })
    )
    return messages.length > 0 ? messages.join(' ') : null
  }

  /** The command of a conflict and its context, as the messages name them. */
  function namesOf({ commandId }: ShortcutConflict): { command: string; context: string } {
    const other = all.value.find((candidate) => candidate.id === commandId)
    return {
      command: other ? commandLabel(other, t) : commandId,
      context: other ? t(`shortcuts.contexts.${other.context}`) : '',
    }
  }

  return {
    filter,
    groups,
    problemMessage,
    resetProblem,
    pluginWarning,
    save: (id: string, binding: string) => shortcuts.setBindings(id, [binding]),
    disable: shortcuts.disable,
    reset: shortcuts.reset,
    resetAll: shortcuts.resetAll,
  }
}
