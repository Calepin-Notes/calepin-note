import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { eventually } from '@/test/library'
import type { PaletteItem } from '@/helpers/palette'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { usePaletteStore } from '@/stores/palette'
import { useTagsStore } from '@/stores/tags'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import { testCodeMirror } from '@/test/plugins'
import { createPluginApi } from '@/plugins/api'
import { useCommandPalette } from './useCommandPalette'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

const keysOf = (items: readonly PaletteItem[], kind: PaletteItem['kind']) =>
  items.filter((item) => item.kind === kind).map((item) => item.key)

test('offers the runnable commands, but not the palette itself', () => {
  const { result } = withSetup(useCommandPalette)
  const commands = keysOf(result.items.value, 'command')
  expect(commands).toContain('command:layout.toggleSidebar')
  expect(commands).not.toContain('command:palette.open')
  expect(commands).not.toContain('command:editor.togglePreview')
})

test('offers notebooks with their path and live tags', async () => {
  const notebooks = useNotebooksStore()
  const child = await notebooks.create({ name: 'Child', parentId: inboxId })
  const note = await useNotesStore().create(inboxId)
  await useTagsStore().addToNotes([note.id], 'idea')
  const { result } = withSetup(useCommandPalette)

  await eventually(() => expect(keysOf(result.items.value, 'tag')).toHaveLength(1))
  const childItem = result.items.value.find((item) => item.key === `notebook:${child.id}`)
  expect(childItem?.label).toBe('Inbox / Child')
})

test('offers no heading nor task without an open note', () => {
  const { result } = withSetup(useCommandPalette)
  expect(keysOf(result.items.value, 'heading')).toEqual([])
  expect(keysOf(result.items.value, 'task')).toEqual([])
})

test('runs a chosen command after closing the palette', async () => {
  const { result } = withSetup(useCommandPalette)
  const palette = usePaletteStore()
  palette.show()
  const sidebar = result.items.value.find((item) => item.key === 'command:layout.toggleSidebar')

  if (sidebar) await result.choose(sidebar)

  expect(palette.open).toBe(false)
  expect(useLayoutStore().columns.sidebar.collapsed).toBe(true)
})

test('leaves the workspace to show a notebook outside it', async () => {
  const other = await useNotebooksStore().create({ name: 'Other', parentId: null })
  const navigation = useNavigationStore()
  navigation.enterWorkspace(inboxId)
  const { result } = withSetup(useCommandPalette)

  await result.choose({ key: `notebook:${other.id}`, kind: 'notebook', target: other.id, label: 'Other' })

  expect(navigation.workspaceScope).toBeNull()
  expect(navigation.view).toEqual({ kind: 'notebook', id: other.id })
})

test('reveals a chosen heading in the editor', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await notes.update(note.id, { body: 'intro\n\n## Plan' })
  useNavigationStore().openNoteId = note.id
  const { result } = withSetup(useCommandPalette)
  await eventually(() => expect(keysOf(result.items.value, 'heading')).toEqual(['heading:3']))

  const heading = result.items.value.find((item) => item.key === 'heading:3')
  if (heading) await result.choose(heading)

  expect(useEditorStore().reveal).toEqual({ noteId: note.id, target: { kind: 'lines', from: 3, to: 3 } })
})

test('a chosen heading or task asks to show the note, so a phone goes to the editor', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await notes.update(note.id, { body: '- [ ] Call back' })
  const navigation = useNavigationStore()
  navigation.open(note.id)
  const before = navigation.noteRequests
  const { result } = withSetup(useCommandPalette)

  await eventually(() => expect(keysOf(result.items.value, 'task')).toEqual(['task:1']))
  const task = result.items.value.find((item) => item.key === 'task:1')
  if (task) await result.choose(task)

  expect(navigation.noteRequests).toBe(before + 1)
  expect(navigation.openNoteId).toBe(note.id)
})

test('offers no heading of the previous note while another one opens', async () => {
  const notes = useNotesStore()
  const first = await notes.create(inboxId)
  const second = await notes.create(inboxId)
  await notes.update(first.id, { body: '# First' })
  await notes.update(second.id, { body: 'intro\n\n# Second' })
  const navigation = useNavigationStore()
  navigation.open(first.id)
  const { result } = withSetup(useCommandPalette)
  await eventually(() => expect(keysOf(result.items.value, 'heading')).toEqual(['heading:1']))

  navigation.open(second.id)

  expect(navigation.openNote?.id).toBe(first.id)
  expect(keysOf(result.items.value, 'heading')).toEqual([])
  await eventually(() => expect(keysOf(result.items.value, 'heading')).toEqual(['heading:3']))
})

test('reveals a chosen heading in the note it was listed from', async () => {
  const notes = useNotesStore()
  const first = await notes.create(inboxId)
  const second = await notes.create(inboxId)
  await notes.update(first.id, { body: 'intro\n\n# Plan' })
  const navigation = useNavigationStore()
  navigation.open(first.id)
  const { result } = withSetup(useCommandPalette)
  await eventually(() => expect(keysOf(result.items.value, 'heading')).toEqual(['heading:3']))
  const heading = result.items.value.find((item) => item.key === 'heading:3')
  navigation.open(second.id)

  if (heading) await result.choose(heading)

  expect(useEditorStore().reveal).toEqual({ noteId: first.id, target: { kind: 'lines', from: 3, to: 3 } })
  expect(navigation.openNoteId).toBe(first.id)
})

function pluginApi() {
  return createPluginApi({ id: 'p', name: 'P', version: '1' }, usePluginRegistryStore().host, testCodeMirror)
}

test("lists a plugin source's items when the palette opens, with the source's name", () => {
  const items = vi.fn(() => [{ id: 'a', label: 'Alpha' }])
  pluginApi().palette.registerSource({ id: 'src', name: 'Snippets', items, choose: () => undefined })
  const { result } = withSetup(useCommandPalette)

  expect(keysOf(result.items.value, 'plugin')).toEqual([])
  usePaletteStore().show()

  const item = result.items.value.find((candidate) => candidate.kind === 'plugin')
  expect(item).toMatchObject({
    key: 'plugin:p.src:a',
    label: 'Alpha',
    source: { key: 'p.src', name: 'Snippets' },
  })
  expect(items).toHaveBeenCalledTimes(1)
})

test('hands a chosen plugin item back to its source', async () => {
  const choose = vi.fn()
  pluginApi().palette.registerSource({ id: 'src', name: 'S', items: () => [{ id: 'a', label: 'A' }], choose })
  const { result } = withSetup(useCommandPalette)
  usePaletteStore().show()
  const item = result.items.value.find((candidate) => candidate.kind === 'plugin')
  if (!item) throw new Error('missing item')

  await result.choose(item)

  expect(choose).toHaveBeenCalledWith('a')
})

test('lists nothing from a plugin source that throws, and goes on', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  pluginApi().palette.registerSource({
    id: 'src',
    name: 'S',
    items: () => {
      throw new Error('broken')
    },
    choose: () => undefined,
  })
  const { result } = withSetup(useCommandPalette)
  usePaletteStore().show()

  expect(keysOf(result.items.value, 'plugin')).toEqual([])
  expect(keysOf(result.items.value, 'command').length).toBeGreaterThan(0)
  vi.restoreAllMocks()
})

test('offers a plugin command with its own label', () => {
  pluginApi().commands.register({ id: 'go', label: 'Insert date', run: () => undefined })
  const { result } = withSetup(useCommandPalette)

  expect(result.items.value.find((item) => item.key === 'command:plugin.p.go')?.label).toBe('Insert date')
})

function editorTarget(canRun: (id: string) => boolean = () => true) {
  const target = { canRun, run: vi.fn() }
  useEditorStore().setCommandTarget(target)
  return target
}

test("offers the editor's commands with their keys while a note is edited only", () => {
  const { result } = withSetup(useCommandPalette)
  usePaletteStore().show()
  expect(keysOf(result.items.value, 'command')).not.toContain('command:format.bold')

  const target = editorTarget()
  const bold = result.items.value.find((item) => item.key === 'command:format.bold')
  expect(bold).toMatchObject({ label: 'Bold', bindings: ['mod+b'] })

  useEditorStore().clearCommandTarget(target)
  expect(keysOf(result.items.value, 'command')).not.toContain('command:format.bold')
})

test('leaves out the editor commands that cannot run now', () => {
  editorTarget((id) => id !== 'assistant.edit')
  const { result } = withSetup(useCommandPalette)
  usePaletteStore().show()

  expect(keysOf(result.items.value, 'command')).toContain('command:lines.sort')
  expect(keysOf(result.items.value, 'command')).not.toContain('command:assistant.edit')
})

test('hands a chosen editor command to the editor, once the palette is closed', async () => {
  const target = editorTarget()
  const palette = usePaletteStore()
  const { result } = withSetup(useCommandPalette)
  palette.show()
  target.run.mockImplementation(() => expect(palette.open).toBe(false))
  const sort = result.items.value.find((item) => item.key === 'command:lines.sort')
  if (!sort) throw new Error('missing item')

  await result.choose(sort)

  expect(target.run).toHaveBeenCalledExactlyOnceWith('lines.sort')
})
