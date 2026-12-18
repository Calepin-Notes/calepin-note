import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { startLibraryWithInbox } from '@/test/components'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { usePaletteStore } from '@/stores/palette'
import { useSearchStore } from '@/stores/search'
import { useNotesStore } from '@/stores/notes'
import { useSharesStore } from '@/stores/shares'
import { eventually } from '@/test/library'
import { useSyncStore } from '@/stores/sync'
import { useTemplatesStore } from '@/stores/templates'
import { normalizeBinding } from '@/helpers/key_bindings'
import { messages } from '@/locales'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { appCommands, shortcutsRoute, templateGalleryRoute, type AppCommandDeps } from './app_commands'

let deps: AppCommandDeps

beforeEach(async () => {
  await startLibraryWithInbox()
  deps = {
    editor: useEditorStore(),
    navigation: useNavigationStore(),
    layout: useLayoutStore(),
    palette: usePaletteStore(),
    sync: useSyncStore(),
    search: useSearchStore(),
    shares: useSharesStore(),
    templates: useTemplatesStore(),
    onboarding: { relaunch: vi.fn() },
    tour: { start: vi.fn() },
    router: await commandRouter(),
    theme: { toggle: vi.fn(), toggleFamily: vi.fn() },
    createNote: vi.fn(async () => undefined),
    duplicateNote: vi.fn(async () => undefined),
  }
})
afterEach(() => useLibraryStore().stop())

/** A real router at `path` (its current route is read), whose later navigations are only recorded. */
async function commandRouter(path = '/'): Promise<Router> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/settings/:tab', name: 'settings', component: { render: () => null } },
    ],
  })
  await router.push(path)
  vi.spyOn(router, 'push').mockResolvedValue(undefined)
  return router
}

function command(id: string) {
  const found = appCommands(deps).find((candidate) => candidate.id === id)
  if (!found) throw new Error(`No command ${id}`)
  return found
}

function labelExists(key: string): boolean {
  const value = key
    .split('.')
    .reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], messages.en)
  return typeof value === 'string'
}

test('has unique ids, translated labels and valid default bindings', () => {
  const commands = appCommands(deps)
  expect(new Set(commands.map((item) => item.id)).size).toBe(commands.length)
  expect(commands.every((item) => labelExists(item.label))).toBe(true)
  expect(
    commands.flatMap((item) => item.bindings).every((binding) => normalizeBinding(binding) === binding)
  ).toBe(true)
})

test('opens the template picker for a new note', () => {
  command('template.new').run()
  expect(useTemplatesStore().pickerOpen).toBe(true)
  expect(useTemplatesStore().pickerNoteId).toBeNull()
})

test('asks the search field to take the focus', () => {
  command('search.focus').run()
  expect(useSearchStore().focusPending).toBe(true)
})

test('shows the collapsed note list before focusing its search field', () => {
  useLayoutStore().toggle('list')

  command('search.focus').run()

  expect(useLayoutStore().columns.list.collapsed).toBe(false)
  expect(useSearchStore().focusPending).toBe(true)
})

test('leaves distraction-free mode to focus the search field', () => {
  useEditorStore().focusMode = true

  command('search.focus').run()

  expect(useEditorStore().focusMode).toBe(false)
  expect(useLayoutStore().columns.list.collapsed).toBe(false)
})

test('leaves a visible note list as it is', () => {
  command('search.focus').run()
  expect(useLayoutStore().columns.list.collapsed).toBe(false)
})

test('opens the palette', () => {
  command('palette.open').run()
  expect(usePaletteStore().open).toBe(true)
})

test('needs an open note to duplicate it, and duplicates the open one', async () => {
  const duplicate = command('note.duplicate')
  expect(duplicate.enabled?.()).toBe(false)

  useNavigationStore().openNoteId = 'n1'
  await duplicate.run()

  expect(duplicate.enabled?.()).toBe(true)
  expect(deps.duplicateNote).toHaveBeenCalledWith('n1')
})

test('creates notes only in views that allow it', () => {
  const create = command('note.new')
  expect(create.enabled?.()).toBe(true)
  useNavigationStore().show({ kind: 'trash' })
  expect(create.enabled?.()).toBe(false)
})

test('goes to views and toggles the columns', () => {
  command('view.trash').run()
  expect(useNavigationStore().view).toEqual({ kind: 'trash' })
  command('view.allNotes').run()
  expect(useNavigationStore().view).toEqual({ kind: 'all' })
  command('layout.toggleList').run()
  expect(useLayoutStore().columns.list.collapsed).toBe(true)
})

test('opens the settings and the shortcut list', () => {
  command('app.settings').run()
  command('app.shortcuts').run()
  expect(deps.router.push).toHaveBeenCalledWith({ name: 'settings', params: { tab: 'account' } })
  expect(deps.router.push).toHaveBeenCalledWith(shortcutsRoute)
})

test('the settings command stays on the open settings tab', async () => {
  deps.router = await commandRouter('/settings/notes')

  command('app.settings').run()

  expect(deps.router.push).not.toHaveBeenCalled()
})

test('opens the activity statistics', () => {
  command('app.stats').run()
  expect(deps.router.push).toHaveBeenCalledWith({ name: 'stats' })
})

test('asks the header for the outline and the actions menu', () => {
  command('editor.outline').run()
  command('editor.actions').run()
  expect(useEditorStore().outlineRequest).toBe(1)
  expect(useEditorStore().actionsRequest).toBe(1)
})

test('cannot go back or forward without history', () => {
  expect(command('history.back').enabled?.()).toBe(false)
  expect(command('history.forward').enabled?.()).toBe(false)
})

test('switches between the light and dark themes from the palette', () => {
  const toggleTheme = command('app.toggleTheme')

  toggleTheme.run()

  expect(deps.theme.toggle).toHaveBeenCalledOnce()
  expect(toggleTheme.inPalette ?? true).toBe(true)
})

test('switches between the Calepin and Graphite color themes from the palette', () => {
  const toggleFamily = command('app.toggleThemeFamily')

  toggleFamily.run()

  expect(deps.theme.toggleFamily).toHaveBeenCalledOnce()
  expect(toggleFamily.inPalette ?? true).toBe(true)
})

test('opens the help page', () => {
  command('help.open').run()

  expect(deps.router.push).toHaveBeenCalledWith({ name: 'help' })
})

test('relaunches the first-launch assistant and restarts the tour', () => {
  command('help.relaunchAssistant').run()
  command('help.restartTour').run()

  expect(deps.onboarding.relaunch).toHaveBeenCalledOnce()
  expect(deps.tour.start).toHaveBeenCalledOnce()
})

test('opens the share dialog of the open note', async () => {
  const navigation = useNavigationStore()
  const inbox = useLibraryStore().notebooks[0]?.id ?? ''
  const note = await useNotesStore().create(inbox)
  navigation.open(note.id)
  await eventually(() => expect(navigation.openNote?.id).toBe(note.id))

  const enabled = command('note.share').enabled?.()
  command('note.share').run()

  expect(enabled).toBe(true)
  expect(useSharesStore().dialogNoteId).toBe(note.id)
})

test('does not offer to share without an open note, nor a note in the trash', async () => {
  const navigation = useNavigationStore()
  const withoutNote = command('note.share').enabled?.()
  const inbox = useLibraryStore().notebooks[0]?.id ?? ''
  const note = await useNotesStore().create(inbox)
  navigation.open(note.id)
  await eventually(() => expect(navigation.openNote?.id).toBe(note.id))

  await useNotesStore().trash([note.id])
  navigation.openNoteId = note.id

  await eventually(() => expect(navigation.openNote?.trashed_at).toBeTruthy())
  expect(withoutNote).toBe(false)
  expect(command('note.share').enabled?.()).toBe(false)
})

test('offers no note window outside the desktop app', () => {
  expect(appCommands(deps).some((item) => item.id === 'note.newWindow')).toBe(false)
})

test('opens a new note in its own window with Cmd/Ctrl+Shift+N in the desktop app', async () => {
  deps.createNoteInWindow = vi.fn(async () => undefined)
  const newWindow = command('note.newWindow')

  await newWindow.run()

  expect(newWindow.bindings).toEqual(['mod+shift+n'])
  expect(newWindow.context).toBe('app')
  expect(deps.createNoteInWindow).toHaveBeenCalledOnce()
})

test('gives the note window command unique ids, a translated label and a valid binding', () => {
  deps.createNoteInWindow = vi.fn(async () => undefined)
  const commands = appCommands(deps)

  expect(new Set(commands.map((item) => item.id)).size).toBe(commands.length)
  expect(labelExists(command('note.newWindow').label)).toBe(true)
  expect(normalizeBinding('mod+shift+n')).toBe('mod+shift+n')
})

test('opens no note window where no note can be created', () => {
  deps.createNoteInWindow = vi.fn(async () => undefined)
  useNavigationStore().show({ kind: 'trash' })

  expect(command('note.newWindow').enabled?.()).toBe(false)
})

test('opens a note window from a view that allows new notes', () => {
  deps.createNoteInWindow = vi.fn(async () => undefined)

  expect(command('note.newWindow').enabled?.()).toBe(true)
})

test('offers no presentation outside the desktop app', () => {
  expect(appCommands(deps).some((item) => item.id === 'note.present')).toBe(false)
})

test('presents the open note with Cmd/Ctrl+Shift+P in the desktop app', async () => {
  deps.presentNote = vi.fn(async () => undefined)
  const navigation = useNavigationStore()
  const note = await useNotesStore().create(useLibraryStore().notebooks[0]?.id ?? '')
  navigation.open(note.id)
  await eventually(() => expect(navigation.currentNote?.id).toBe(note.id))
  const present = command('note.present')

  const enabled = present.enabled?.()
  await present.run()

  expect(enabled).toBe(true)
  expect(present.bindings).toEqual(['mod+shift+p'])
  expect(labelExists(present.label)).toBe(true)
  expect(deps.presentNote).toHaveBeenCalledWith(note.id)
})

test('presents nothing without an open note', () => {
  deps.presentNote = vi.fn(async () => undefined)

  expect(command('note.present').enabled?.()).toBe(false)
})

test('opens the template gallery in the Notes tab of the settings', () => {
  const before = deps.templates.galleryRequest
  command('template.gallery').run()
  expect(deps.templates.galleryRequest).toBe(before + 1)
  expect(deps.router.push).toHaveBeenCalledWith({
    name: 'settings',
    params: { tab: 'notes' },
    hash: '#template-gallery',
  })
  expect(templateGalleryRoute).toEqual({
    name: 'settings',
    params: { tab: 'notes' },
    hash: '#template-gallery',
  })
})
