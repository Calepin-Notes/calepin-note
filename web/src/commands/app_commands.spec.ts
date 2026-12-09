import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { usePaletteStore } from '@/stores/palette'
import { useSearchStore } from '@/stores/search'
import { useSyncStore } from '@/stores/sync'
import { useTemplatesStore } from '@/stores/templates'
import { normalizeBinding } from '@/helpers/key_bindings'
import { reservedChords } from '@/helpers/shortcuts'
import { messages } from '@/locales'
import { appCommands, shortcutsRoute, type AppCommandDeps } from './app_commands'

let deps: AppCommandDeps
let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  deps = {
    editor: useEditorStore(),
    navigation: useNavigationStore(),
    layout: useLayoutStore(),
    palette: usePaletteStore(),
    sync: useSyncStore(),
    search: useSearchStore(),
    templates: useTemplatesStore(),
    router: { push: vi.fn() },
    createNote: vi.fn(async () => undefined),
    duplicateNote: vi.fn(async () => undefined),
  }
})
afterEach(() => useLibraryStore().stop())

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

/** Opens a new note of the inbox, once the library shows it. */
async function openNewNote(): Promise<string> {
  const note = await useNotesStore().create(inboxId)
  useNavigationStore().openNoteId = note.id
  await eventually(() => expect(useNavigationStore().openNote?.id).toBe(note.id))
  return note.id
}

test('needs an open note to duplicate it, and duplicates the open one', async () => {
  const duplicate = command('note.duplicate')
  expect(duplicate.enabled?.()).toBe(false)
  const id = await openNewNote()

  await duplicate.run()

  expect(duplicate.enabled?.()).toBe(true)
  expect(deps.duplicateNote).toHaveBeenCalledWith(id)
})

test('cannot duplicate a note in the trash, leaving its keys alone', async () => {
  const id = await openNewNote()

  await useNotesStore().trash([id])

  await eventually(() => expect(command('note.duplicate').enabled?.()).toBe(false))
})

test('shows a template binding browsers do not keep for a new tab first', () => {
  expect(command('template.new').bindings[0]).toBe('mod+alt+t')
})

test('uses no default chord that needs AltGr on AZERTY', () => {
  const altGrKeys = new Set(['[', ']', '\\', '{', '}', '|', '@', '#', '~', '`', '^'])
  const chords = appCommands(deps).flatMap((item) => item.bindings.flatMap((binding) => binding.split(' ')))

  expect(chords.filter((chord) => altGrKeys.has(chord.split('+').at(-1) ?? ''))).toEqual([])
})

test('uses no chord kept for editing or by the browser by default', () => {
  const chords = appCommands(deps).flatMap((item) => item.bindings.map((binding) => binding.split(' ')[0]))

  expect(chords.filter((chord) => reservedChords.has(chord ?? ''))).toEqual([])
})

test('uses letter chords for history and the sidebar', () => {
  expect(command('history.back').bindings).toEqual(['mod+alt+o'])
  expect(command('history.forward').bindings).toEqual(['mod+alt+p'])
  expect(command('layout.toggleSidebar').bindings).toEqual(['mod+alt+b'])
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
  expect(deps.router.push).toHaveBeenCalledWith({ name: 'settings' })
  expect(deps.router.push).toHaveBeenCalledWith(shortcutsRoute)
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
