import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { appCommands } from '@/commands/app_commands'
import type { AppCommand, CommandInfo } from '@/commands/types'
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
import { PRESENTATION_ROUTE } from '@/helpers/presentation'
import { withoutTakenBindings } from '@/helpers/shortcuts'
import { useLibraryStore } from '@/stores/library'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import { useNoteActions } from './useNoteActions'
import { useTheme } from './useTheme'

/**
 * The command registry (SPEC §8.5, §8.9): app and list commands bound to
 * the stores, those of the plugins (desktop app, #211: they may come after
 * the mount, hence computed lists), the editor's commands, and the
 * bindings in effect for each.
 */
export function useCommands() {
  const router = useRouter()
  const shortcuts = useShortcutsStore()
  const { createNote, createNoteInWindow, duplicateNote } = useNoteActions()
  const windows = desktopWindows()
  const library = useLibraryStore()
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
  /** Saves the open draft, then shows the note as slides. */
  async function presentNote(id: string): Promise<void> {
    await library.flushPending()
    await router.push({ name: PRESENTATION_ROUTE, params: { id } })
  }

  /** Plugin commands lose a default key the app already uses: the app's shortcuts win. */
  const app = computed<AppCommand[]>(() => [
    ...builtIn,
    ...withoutTakenBindings(plugins.commands, bound([...builtIn, ...editorCommands])),
  ])
  const all = computed<CommandInfo[]>(() => [...app.value, ...editorCommands])

  /** Every command with the bindings in effect (reactive to the user's changes). */
  function bound<T extends CommandInfo>(commands: readonly T[]): (T & { bindings: readonly string[] })[] {
    return commands.map((command) => ({ ...command, bindings: shortcuts.bindingsOf(command) }))
  }

  /** Whether an app command can run now. */
  function isEnabled(command: AppCommand): boolean {
    return command.enabled?.() ?? true
  }

  return { app, all, bound, isEnabled }
}
