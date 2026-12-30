import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { builtInCommands } from '@/editor/built_in_keys'
import { editorKeys } from '@/editor/editor_commands'
import { useShortcutsStore } from '@/stores/shortcuts'
import { useCommands } from './useCommands'

/**
 * CodeMirror key bindings of the editor (SPEC §8.9): the user's bindings
 * of the editor commands, after the app-wide ones that win over them, and
 * CodeMirror's own keys without those the user changed.
 */
export function useEditorKeymap() {
  const { locale } = useI18n()
  const shortcuts = useShortcutsStore()
  const { app, bound, isEnabled } = useCommands()

  return computed(() =>
    editorKeys({
      bindingsOf: shortcuts.bindingsOf,
      locale: () => locale.value,
      appCommands: bound(app.value.filter((command) => command.context === 'app')).map((command) => ({
        bindings: command.bindings,
        enabled: () => isEnabled(command),
      })),
      customizedBuiltIns: builtInCommands.filter(shortcuts.isCustomized),
    })
  )
}
