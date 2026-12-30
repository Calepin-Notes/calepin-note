import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { appCommands } from '@/commands/app_commands'
import type { AppCommand, CommandInfo } from '@/commands/types'
import { builtInCommands } from '@/editor/built_in_keys'
import { editorCommands } from '@/editor/editor_commands'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import { useNavigationStore } from '@/stores/navigation'
import { useOnboardingStore } from '@/stores/onboarding'
import { useTourStore } from '@/stores/tour'
import { usePaletteStore } from '@/stores/palette'
import { useSearchStore } from '@/stores/search'
import { useSharesStore } from '@/stores/shares'
import { useShortcutsStore } from '@/stores/shortcuts'
import { useSyncStore } from '@/stores/sync'
import { useTemplatesStore } from '@/stores/templates'
import { desktopWindows } from '@/helpers/desktop_window'
import { withoutTakenBindings } from '@/helpers/shortcuts'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import { useDesktopNoteActions } from './useDesktopNoteActions'
import { useNoteActions } from './useNoteActions'
import { useTheme } from './useTheme'

/**
 * The command registry (SPEC §8.5, §8.9): app and list commands bound to
 * the stores, those of the plugins (desktop app, #211: they may come after
 * the mount, hence computed lists), the editor's commands and CodeMirror's
 * own (undo, search, cursors…), and the
 * bindings in effect for each.
 */
export function useCommands() {
  const router = useRouter()
  const shortcuts = useShortcutsStore()
  const { createNote, createNoteInWindow, duplicateNote } = useNoteActions()
  const windows = desktopWindows()
  const { presentNote } = useDesktopNoteActions(windows)
  const plugins = usePluginRegistryStore()
  const builtIn: AppCommand[] = appCommands({
    editor: useEditorStore(),
    navigation: useNavigationStore(),
    layout: useLayoutStore(),
    palette: usePaletteStore(),
    sync: useSyncStore(),
    search: useSearchStore(),
    shares: useSharesStore(),
    templates: useTemplatesStore(),
    onboarding: useOnboardingStore(),
    tour: useTourStore(),
    router,
    theme: useTheme(),
    createNote,
    createNoteInWindow: windows ? () => createNoteInWindow((id) => windows.openNote(id)) : undefined,
    presentNote: windows ? presentNote : undefined,
    duplicateNote,
  })

  /** Plugin commands lose a default key the app already uses: the app's shortcuts win. */
  const app = computed<AppCommand[]>(() => [
    ...builtIn,
    ...withoutTakenBindings(plugins.commands, bound([...builtIn, ...editorCommands])),
  ])
  /**
   * CodeMirror's own commands without the keys the app or the editor's
   * commands take from them (Mod-I is italic). A key claimed only while an
   * app command can run (Mod-[) still works the rest of the time.
   */
  const builtInEditor = computed<CommandInfo[]>(() =>
    withoutTakenBindings(
      builtInCommands,
      bound([
        ...app.value.filter((command) => command.context === 'app' && !command.enabled),
        ...editorCommands,
      ])
    )
  )
  const all = computed<CommandInfo[]>(() => [...app.value, ...editorCommands, ...builtInEditor.value])

  /** Default bindings of a command as declared, those another command takes from it included. */
  function defaultsOf(id: string): readonly string[] {
    const declared: CommandInfo[] = [...builtIn, ...plugins.commands, ...editorCommands, ...builtInCommands]
    return declared.find((command) => command.id === id)?.bindings ?? []
  }

  /** Every command with the bindings in effect (reactive to the user's changes). */
  function bound<T extends CommandInfo>(commands: readonly T[]): (T & { bindings: readonly string[] })[] {
    return commands.map((command) => ({ ...command, bindings: shortcuts.bindingsOf(command) }))
  }

  /** Whether an app command can run now. */
  function isEnabled(command: AppCommand): boolean {
    return command.enabled?.() ?? true
  }

  return { app, all, bound, defaultsOf, isEnabled }
}
