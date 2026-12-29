import { afterEach, beforeEach, expect, test } from 'vitest'
import { nextTick } from 'vue'
import { TEST_USER_ID } from '@/db/test_database'
import { useLocalDatabase } from '@/db/session'
import { eventually, startTestLibrary } from '@/test/library'
import { useLibraryStore } from './library'
import { useNavigationStore } from './navigation'
import { useNotebooksStore } from './notebooks'
import { useNotesStore } from './notes'

let workId: string
let subId: string
let inboxId: string

beforeEach(async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  const notes = useNotesStore()
  await notebooks.ensureDefault('Inbox')
  await eventually(() => expect(notebooks.defaultNotebook).not.toBeNull())
  inboxId = notebooks.defaultNotebook?.id ?? ''
  workId = (await notebooks.create({ name: 'Work', parentId: null })).id
  subId = (await notebooks.create({ name: 'Sub', parentId: workId })).id
  await notes.create(inboxId)
  await notes.create(workId)
  await notes.create(subId)
  await eventually(() => expect(notes.all).toHaveLength(3))
})
afterEach(() => useLibraryStore().stop())

test('a collapsed notebook lists the notes of its subnotebooks', async () => {
  const navigation = useNavigationStore()

  navigation.show({ kind: 'notebook', id: workId })
  expect(navigation.visibleNotes).toHaveLength(2)
  expect(navigation.showsPaths).toBe(true)
  navigation.toggleExpanded(workId)

  expect(navigation.visibleNotes).toHaveLength(1)
  expect(navigation.showsPaths).toBe(false)
})

test('a workspace restricts every view to its notebooks', async () => {
  const navigation = useNavigationStore()

  navigation.enterWorkspace(workId)
  navigation.show({ kind: 'all' })

  expect(navigation.visibleNotes).toHaveLength(2)
  expect(navigation.workspaceNotes).toHaveLength(2)
  navigation.leaveWorkspace()
  expect(navigation.visibleNotes).toHaveLength(3)
})

test('checks notes and forgets those that leave the view', async () => {
  const navigation = useNavigationStore()
  navigation.setAllChecked(true)
  expect(navigation.checkedIds.size).toBe(3)

  navigation.show({ kind: 'notebook', id: inboxId })
  expect(navigation.checkedIds.size).toBe(0)
  navigation.setAllChecked(true)
  await useNotesStore().trash([...navigation.checkedIds])

  await eventually(() => expect(navigation.checkedIds.size).toBe(0))
})

test('remembers sort mode and expanded notebooks', async () => {
  const navigation = useNavigationStore()

  navigation.sortMode = 'title'
  navigation.toggleExpanded(workId)
  await nextTick()

  expect(localStorage.getItem(`notes.sort.${TEST_USER_ID}`)).toBe('"title"')
  expect(localStorage.getItem(`notebooks.expanded.${TEST_USER_ID}`)).toBe(JSON.stringify([workId]))
})

test('scopes the trash to the workspace, deleted subnotebooks included', async () => {
  const navigation = useNavigationStore()
  const notes = useNotesStore()
  await notes.trash(notes.all.filter((note) => note.notebook_id === inboxId).map((note) => note.id))
  await useNotebooksStore().remove(subId)

  navigation.enterWorkspace(workId)

  await eventually(() => expect(navigation.trashNotes.map((note) => note.notebook_id)).toEqual([subId]))
})

test('places new and restored notes inside the workspace', () => {
  const navigation = useNavigationStore()
  expect(navigation.newNoteNotebook).toBe(inboxId)

  navigation.enterWorkspace(workId)
  navigation.show({ kind: 'all' })

  expect(navigation.newNoteNotebook).toBe(workId)
  expect(navigation.restoreNotebook).toBe(workId)
})

test('reset forgets the view, the open note and the selection', () => {
  const navigation = useNavigationStore()
  navigation.show({ kind: 'trash' })
  navigation.openNoteId = 'x'
  navigation.setAllChecked(true)

  navigation.reset()

  expect(navigation.view).toEqual({ kind: 'all' })
  expect(navigation.openNoteId).toBeNull()
  expect(navigation.checkedIds.size).toBe(0)
})

test('falls back to all notes when the viewed notebook is deleted', async () => {
  const navigation = useNavigationStore()
  navigation.show({ kind: 'notebook', id: subId })

  await useNotebooksStore().remove(subId)

  await eventually(() => expect(navigation.view).toEqual({ kind: 'all' }))
})

test('counts each note the user opens, the same one again included', () => {
  const navigation = useNavigationStore()

  navigation.open('a')
  navigation.open('a')

  expect(navigation.openNoteId).toBe('a')
  expect(navigation.noteRequests).toBe(2)
})

test('counts each view the user chooses', () => {
  const navigation = useNavigationStore()

  navigation.show({ kind: 'trash' })
  navigation.show({ kind: 'trash' })

  expect(navigation.viewRequests).toBe(2)
})

test('entering or leaving a workspace and automatic fallbacks are not view requests', async () => {
  const navigation = useNavigationStore()
  navigation.show({ kind: 'notebook', id: subId })
  const before = navigation.viewRequests

  navigation.enterWorkspace(workId)
  navigation.leaveWorkspace()
  navigation.show({ kind: 'notebook', id: subId })
  await useNotebooksStore().remove(subId)
  await eventually(() => expect(navigation.view).toEqual({ kind: 'all' }))

  expect(navigation.viewRequests).toBe(before + 1)
})

test('keeps the previous note open while another one is read, but not as the current note', async () => {
  const navigation = useNavigationStore()
  const [first, second] = useNotesStore().all
  navigation.open(first?.id ?? '')
  await eventually(() => expect(navigation.currentNote?.id).toBe(first?.id))

  navigation.open(second?.id ?? '')

  expect(navigation.openNote?.id).toBe(first?.id)
  expect(navigation.currentNote).toBeNull()
  await eventually(() => expect(navigation.currentNote?.id).toBe(second?.id))
  expect(navigation.openNote?.id).toBe(second?.id)
})

test('opens a new note at once, before it is written', async () => {
  const navigation = useNavigationStore()
  const previous = useNotesStore().all[0]
  navigation.open(previous?.id ?? '')
  await eventually(() => expect(navigation.currentNote?.id).toBe(previous?.id))
  const requests = navigation.noteRequests

  const { note, stored } = useNotesStore().begin(workId)
  navigation.openNew(note, stored)

  expect(navigation.currentNote).toEqual(note)
  expect(navigation.noteRequests).toBe(requests + 1)
  await stored
  await useNotesStore().update(note.id, { title: 'Followed' })
  await eventually(() => expect(navigation.currentNote?.title).toBe('Followed'))
})

test('keeps a new note open while its row is still missing, whatever the write takes', async () => {
  const navigation = useNavigationStore()
  const note = { ...(await useNotesStore().create(workId)), id: 'not-written-yet' }
  let written = () => {}
  const stored = new Promise<void>((resolve) => (written = resolve))

  navigation.openNew(note, stored)
  // The live query answers "no such row" meanwhile.
  await new Promise((resolve) => setTimeout(resolve, 100))

  expect(navigation.currentNote?.id).toBe(note.id)
  await useLocalDatabase().notes.put({ ...note, title: 'Written' })
  written()
  await eventually(() => expect(navigation.currentNote?.title).toBe('Written'))
  await useLocalDatabase().notes.delete(note.id)
  await eventually(() => expect(navigation.currentNote).toBeNull())
})

test('goes back to the previous note when the new one cannot be written', async () => {
  const navigation = useNavigationStore()
  const previous = useNotesStore().all[0]
  navigation.open(previous?.id ?? '')
  const note = { ...(await useNotesStore().create(workId)), id: 'never-written' }

  navigation.openNew(note, Promise.reject(new Error('quota')))

  await eventually(() => expect(navigation.currentNote?.id).toBe(previous?.id))
})
