import type { Router } from 'vue-router'
import { allowsNewNotes } from '@/helpers/note_filters'
import { canShareNote } from '@/helpers/shared_notes'
import type { useEditorStore } from '@/stores/editor'
import type { useLayoutStore } from '@/stores/layout'
import type { useOnboardingStore } from '@/stores/onboarding'
import type { useTourStore } from '@/stores/tour'
import type { useNavigationStore } from '@/stores/navigation'
import type { usePaletteStore } from '@/stores/palette'
import type { useSearchStore } from '@/stores/search'
import type { useSharesStore } from '@/stores/shares'
import type { useSyncStore } from '@/stores/sync'
import type { useTemplatesStore } from '@/stores/templates'
import type { ThemeState } from '@/composables/useTheme'
import { DEFAULT_SETTINGS_TAB, settingsRoute } from '@/helpers/settings_tabs'
import type { AppCommand } from './types'

/**
 * What the app commands act on, passed in so that the list stays plain
 * data that tests can build with real stores.
 */
export interface AppCommandDeps {
  editor: ReturnType<typeof useEditorStore>
  navigation: ReturnType<typeof useNavigationStore>
  layout: ReturnType<typeof useLayoutStore>
  palette: ReturnType<typeof usePaletteStore>
  sync: ReturnType<typeof useSyncStore>
  search: ReturnType<typeof useSearchStore>
  shares: Pick<ReturnType<typeof useSharesStore>, 'openDialog'>
  templates: ReturnType<typeof useTemplatesStore>
  onboarding: Pick<ReturnType<typeof useOnboardingStore>, 'relaunch'>
  tour: Pick<ReturnType<typeof useTourStore>, 'start'>
  router: Pick<Router, 'push' | 'currentRoute'>
  theme: Pick<ThemeState, 'toggle' | 'toggleFamily'>
  createNote: () => Promise<void>
  /**
   * Desktop app only: a new note in its own window (SPEC §8.10). Without
   * it (web), the command is not offered at all.
   */
  createNoteInWindow?: () => Promise<void>
  /** Desktop app only: presents a note as slides (SPEC §8.10). */
  presentNote?: (id: string) => Promise<void>
  duplicateNote: (id: string) => Promise<void>
}

/** Route of the shortcut list in the settings. */
export const shortcutsRoute = settingsRoute('shortcuts')

/** Route of the template gallery, in the Notes tab of the settings. */
export const templateGalleryRoute = settingsRoute('notes', 'template-gallery')

/**
 * Focuses the note list's search field, showing the list first when it is
 * collapsed or hidden by distraction-free mode (the field then takes the
 * focus once mounted, see `search.focusSearch`).
 */
function showSearch({ editor, layout, search }: AppCommandDeps): void {
  editor.focusMode = false
  if (layout.columns.list.collapsed) layout.toggle('list')
  search.focusSearch()
}

/**
 * The commands run outside the editor (SPEC §8.1, §8.4, §8.5, §8.9). To add
 * one: an entry here with a unique id, a label key in `commands.json` (fr
 * and en) and its default bindings; it shows in the palette and in the
 * shortcut list, and its keys work at once.
 */
export function appCommands(deps: AppCommandDeps): AppCommand[] {
  return [...commonCommands(deps), ...desktopCommands(deps)]
}

/**
 * Commands of the desktop app only. Cmd/Ctrl+Shift+N opens a new note in a
 * window of its own (issue #107), in the notebook a new note of the current
 * view would go to; Cmd/Ctrl+Shift+P presents the open note (issue #110).
 */
function desktopCommands(deps: AppCommandDeps): AppCommand[] {
  return [...noteWindowCommands(deps), ...presentationCommands(deps)]
}

function presentationCommands(deps: AppCommandDeps): AppCommand[] {
  const { presentNote, navigation } = deps
  if (!presentNote) return []
  return [
    {
      id: 'note.present',
      label: 'commands.note.present',
      context: 'app',
      bindings: ['mod+shift+p'],
      enabled: () => navigation.currentNote !== null,
      run: () => (navigation.openNoteId ? presentNote(navigation.openNoteId) : undefined),
    },
  ]
}

function noteWindowCommands(deps: AppCommandDeps): AppCommand[] {
  const { createNoteInWindow } = deps
  if (!createNoteInWindow) return []
  return [
    {
      id: 'note.newWindow',
      label: 'commands.note.newWindow',
      context: 'app',
      bindings: ['mod+shift+n'],
      enabled: () => allowsNewNotes(deps.navigation.view) && deps.navigation.newNoteNotebook !== null,
      run: createNoteInWindow,
    },
  ]
}

function commonCommands(deps: AppCommandDeps): AppCommand[] {
  const { editor, navigation, layout, palette } = deps
  const hasNote = () => navigation.openNoteId !== null
  return [
    {
      id: 'palette.open',
      label: 'commands.palette.open',
      context: 'app',
      bindings: ['mod+k'],
      run: () => palette.show(),
      inPalette: false,
    },
    {
      id: 'note.new',
      label: 'commands.note.new',
      context: 'app',
      bindings: ['mod+alt+n'],
      enabled: () => allowsNewNotes(navigation.view) && navigation.newNoteNotebook !== null,
      run: deps.createNote,
    },
    {
      // Browsers keep Ctrl/Cmd+T for a new tab: the second binding works there.
      id: 'template.new',
      label: 'commands.template.new',
      context: 'app',
      bindings: ['mod+t', 'mod+alt+t'],
      run: () => deps.templates.openPicker(),
    },
    {
      id: 'template.gallery',
      label: 'commands.template.gallery',
      context: 'app',
      bindings: [],
      run: () => {
        // Already on the gallery, the address does not change: the request scrolls to it again.
        deps.templates.requestGallery()
        return deps.router.push(templateGalleryRoute)
      },
    },
    {
      id: 'search.focus',
      label: 'commands.search.focus',
      context: 'app',
      bindings: ['mod+shift+f'],
      run: () => showSearch(deps),
    },
    {
      id: 'note.duplicate',
      label: 'commands.note.duplicate',
      context: 'list',
      bindings: ['mod+d'],
      enabled: hasNote,
      run: () => (navigation.openNoteId ? deps.duplicateNote(navigation.openNoteId) : undefined),
    },
    {
      // Opens the share dialog of the open note (SPEC §8.8); not for a note in the trash.
      id: 'note.share',
      label: 'commands.note.share',
      context: 'app',
      bindings: [],
      enabled: () => canShareNote(navigation.openNote),
      run: () => (navigation.openNoteId ? deps.shares.openDialog(navigation.openNoteId) : undefined),
    },
    {
      id: 'history.back',
      label: 'commands.history.back',
      context: 'app',
      bindings: ['mod+['],
      enabled: () => editor.canGoBack,
      run: editor.goBack,
    },
    {
      id: 'history.forward',
      label: 'commands.history.forward',
      context: 'app',
      bindings: ['mod+]'],
      enabled: () => editor.canGoForward,
      run: editor.goForward,
    },
    {
      id: 'editor.togglePreview',
      label: 'commands.editor.togglePreview',
      context: 'app',
      bindings: ['mod+e'],
      enabled: hasNote,
      run: editor.togglePreview,
    },
    {
      id: 'editor.toggleSplit',
      label: 'commands.editor.toggleSplit',
      context: 'app',
      bindings: ['mod+p'],
      enabled: hasNote,
      run: editor.toggleSplit,
    },
    {
      id: 'editor.toggleFocus',
      label: 'commands.editor.toggleFocus',
      context: 'app',
      bindings: ['mod+shift+d'],
      enabled: hasNote,
      run: editor.toggleFocusMode,
    },
    {
      id: 'editor.actions',
      label: 'commands.editor.actions',
      context: 'app',
      bindings: ['mod+j'],
      enabled: hasNote,
      run: editor.requestActions,
    },
    {
      id: 'editor.outline',
      label: 'commands.editor.outline',
      context: 'app',
      bindings: [],
      enabled: hasNote,
      run: editor.requestOutline,
    },
    {
      id: 'layout.toggleSidebar',
      label: 'commands.layout.toggleSidebar',
      context: 'app',
      bindings: ['mod+\\'],
      run: () => layout.toggle('sidebar'),
    },
    {
      id: 'layout.toggleList',
      label: 'commands.layout.toggleList',
      context: 'app',
      bindings: [],
      run: () => layout.toggle('list'),
    },
    {
      id: 'view.allNotes',
      label: 'commands.view.allNotes',
      context: 'app',
      bindings: ['g a'],
      run: () => navigation.show({ kind: 'all' }),
    },
    {
      id: 'view.trash',
      label: 'commands.view.trash',
      context: 'app',
      bindings: ['g t'],
      run: () => navigation.show({ kind: 'trash' }),
    },
    {
      id: 'sync.now',
      label: 'commands.sync.now',
      context: 'app',
      bindings: [],
      run: () => deps.sync.syncNow(),
    },
    {
      id: 'app.settings',
      label: 'commands.app.settings',
      context: 'app',
      bindings: ['mod+,'],
      // Already in the settings: stays on the open tab.
      run: () => {
        if (deps.router.currentRoute.value.name !== 'settings') void deps.router.push(settingsRoute(DEFAULT_SETTINGS_TAB))
      },
    },
    {
      id: 'app.stats',
      label: 'commands.app.stats',
      context: 'app',
      bindings: [],
      run: () => deps.router.push({ name: 'stats' }),
    },
    {
      id: 'app.shortcuts',
      label: 'commands.app.shortcuts',
      context: 'app',
      bindings: ['?'],
      run: () => deps.router.push(shortcutsRoute),
    },
    {
      id: 'app.toggleTheme',
      label: 'commands.app.toggleTheme',
      context: 'app',
      bindings: [],
      run: () => deps.theme.toggle(),
    },
    {
      id: 'app.toggleThemeFamily',
      label: 'commands.app.toggleThemeFamily',
      context: 'app',
      bindings: [],
      run: () => deps.theme.toggleFamily(),
    },
    {
      id: 'help.open',
      label: 'commands.help.open',
      context: 'app',
      bindings: [],
      run: () => deps.router.push({ name: 'help' }),
    },
    {
      id: 'help.relaunchAssistant',
      label: 'commands.help.relaunchAssistant',
      context: 'app',
      bindings: [],
      run: () => deps.onboarding.relaunch(),
    },
    {
      id: 'help.restartTour',
      label: 'commands.help.restartTour',
      context: 'app',
      bindings: [],
      run: () => deps.tour.start(),
    },
  ]
}
