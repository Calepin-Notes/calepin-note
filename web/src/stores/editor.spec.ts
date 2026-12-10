import { afterEach, beforeEach, expect, test } from 'vitest'
import { nextTick } from 'vue'
import { TEST_USER_ID } from '@/db/test_database'
import { eventually, startTestLibrary } from '@/test/library'
import { useEditorStore } from './editor'
import { useLibraryStore } from './library'
import { useNavigationStore } from './navigation'
import { useNotebooksStore } from './notebooks'
import { useNotesStore } from './notes'

let inboxId: string

beforeEach(async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  await notebooks.ensureDefault('Inbox')
  await eventually(() => expect(notebooks.defaultNotebook).not.toBeNull())
  inboxId = notebooks.defaultNotebook?.id ?? ''
})
afterEach(() => useLibraryStore().stop())

async function openNotes(count: number): Promise<string[]> {
  const notes = useNotesStore()
  const navigation = useNavigationStore()
  const ids: string[] = []
  for (let index = 0; index < count; index += 1) {
    const note = await notes.create(inboxId)
    ids.push(note.id)
    navigation.openNoteId = note.id
    await nextTick()
  }
  await eventually(() => expect(notes.all).toHaveLength(count))
  return ids
}

test('toggles the display modes and remembers them per user', async () => {
  const editor = useEditorStore()
  editor.togglePreview()
  expect(editor.mode).toBe('preview')
  editor.toggleSplit()
  expect(editor.mode).toBe('split')
  editor.toggleSplit()
  expect(editor.mode).toBe('editor')
  editor.setPreference('lineNumbers', true)
  await nextTick()
  expect(JSON.parse(localStorage.getItem(`editor.preferences.${TEST_USER_ID}`) ?? '{}')).toMatchObject({
    mode: 'editor',
    lineNumbers: true,
  })
})

test('remembers that the title lookup of pasted links was turned off', async () => {
  const editor = useEditorStore()
  expect(editor.preferences.fetchUrlTitles).toBe(true)

  editor.setPreference('fetchUrlTitles', false)
  await nextTick()

  const stored = JSON.parse(localStorage.getItem(`editor.preferences.${TEST_USER_ID}`) ?? '{}') as unknown
  expect(stored).toMatchObject({ fetchUrlTitles: false })
})

test('goes back and forward between opened notes', async () => {
  const editor = useEditorStore()
  const navigation = useNavigationStore()
  const [first, second] = await openNotes(2)
  expect(editor.canGoBack).toBe(true)

  editor.goBack()
  await nextTick()
  expect(navigation.openNoteId).toBe(first)
  expect(editor.canGoForward).toBe(true)

  editor.goForward()
  expect(navigation.openNoteId).toBe(second)
})

test('opens a link and remembers what to reveal', async () => {
  const editor = useEditorStore()
  const navigation = useNavigationStore()
  const [target] = await openNotes(1)
  navigation.openNoteId = null

  editor.openLink(target ?? '', { kind: 'lines', from: 2, to: 3 })

  expect(navigation.openNoteId).toBe(target)
  expect(editor.reveal).toEqual({ noteId: target, target: { kind: 'lines', from: 2, to: 3 } })
})

test('ignores links to missing notes', () => {
  const editor = useEditorStore()
  editor.openLink('missing', { kind: 'note' })
  expect(useNavigationStore().openNoteId).toBeNull()
})

test('toggles distraction-free mode and resets', () => {
  const editor = useEditorStore()
  editor.toggleFocusMode()
  expect(editor.focusMode).toBe(true)
  editor.reset()
  expect(editor.focusMode).toBe(false)
  expect(editor.history.entries).toEqual([])
})

test('leaves distraction-free mode when no note is open any more', async () => {
  const editor = useEditorStore()
  const navigation = useNavigationStore()
  await openNotes(1)
  editor.toggleFocusMode()

  navigation.openNoteId = null
  await nextTick()

  expect(editor.focusMode).toBe(false)
})

test('reveals a line of a note', async () => {
  const editor = useEditorStore()
  const [id] = await openNotes(1)

  editor.revealLine(id ?? '', 7)

  expect(editor.reveal).toEqual({ noteId: id, target: { kind: 'lines', from: 7, to: 7 } })
})

test('revealing a line counts as a request to show its note', async () => {
  const editor = useEditorStore()
  const navigation = useNavigationStore()
  const [id] = await openNotes(1)
  const before = navigation.noteRequests

  editor.revealLine(id ?? '', 2)

  expect(navigation.noteRequests).toBe(before + 1)
})

test('reveals a line in the note it was read from, opening it again', async () => {
  const editor = useEditorStore()
  const navigation = useNavigationStore()
  const [first, second] = await openNotes(2)
  expect(navigation.openNoteId).toBe(second)

  editor.revealLine(first ?? '', 4)

  expect(editor.reveal).toEqual({ noteId: first, target: { kind: 'lines', from: 4, to: 4 } })
  expect(navigation.openNoteId).toBe(first)
})

test('reveals nothing in a note that does not exist', () => {
  const editor = useEditorStore()
  const navigation = useNavigationStore()
  editor.revealLine('missing', 3)
  expect(editor.reveal).toBeNull()
  expect(navigation.noteRequests).toBe(0)
})

test('going back or forward counts as a request to show the note', async () => {
  const editor = useEditorStore()
  const navigation = useNavigationStore()
  await openNotes(2)
  const before = navigation.noteRequests

  editor.goBack()
  editor.goForward()

  expect(navigation.noteRequests).toBe(before + 2)
})

test('asks for the outline and follows the active line, reset on another note', async () => {
  const editor = useEditorStore()
  await openNotes(1)
  editor.requestOutline()
  editor.activeLine = 12

  await openNotes(1)

  expect(editor.outlineRequest).toBe(1)
  expect(editor.activeLine).toBe(1)
})
