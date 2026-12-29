import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { eventually, storedNote } from '@/test/library'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useTagsStore } from '@/stores/tags'
import { useTemplatesStore } from '@/stores/templates'
import { noticeOf } from '@/test/notices'
import { useNoteActions } from './useNoteActions'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

function openedNote() {
  const id = useNavigationStore().openNoteId
  return id ? useNotesStore().byId.get(id) : undefined
}

test('createNote puts the note in the default notebook and opens it', async () => {
  const { result } = withSetup(useNoteActions)

  await result.createNote()

  await eventually(() => expect(openedNote()?.notebook_id).toBe(inboxId))
})

test('createNote opens the note before it is written', async () => {
  const { result } = withSetup(useNoteActions)

  const created = result.createNote()

  expect(useNavigationStore().currentNote?.notebook_id).toBe(inboxId)
  await created
})

test('createNote uses the viewed notebook', async () => {
  const workId = (await useNotebooksStore().create({ name: 'Work', parentId: null })).id
  await eventually(() => expect(useNotebooksStore().byId.has(workId)).toBe(true))
  useNavigationStore().show({ kind: 'notebook', id: workId })
  const { result } = withSetup(useNoteActions)

  await result.createNote()

  await eventually(() => expect(openedNote()?.notebook_id).toBe(workId))
})

test('createNote gives the viewed status', async () => {
  useNavigationStore().show({ kind: 'status', status: 'active' })
  const { result } = withSetup(useNoteActions)

  await result.createNote()

  await eventually(() => expect(openedNote()?.status).toBe('active'))
})

test('createNote gives the viewed tag', async () => {
  const tags = useTagsStore()
  const source = await useNotesStore().create(inboxId)
  const tag = await tags.addToNotes([source.id], 'ideas')
  await eventually(() => expect(tags.all).toHaveLength(1))
  useNavigationStore().show({ kind: 'tag', id: tag?.id ?? '' })
  const { result } = withSetup(useNoteActions)

  await result.createNote()

  await eventually(() =>
    expect(tags.tagsOf(useNavigationStore().openNoteId ?? '').map((t) => t.name)).toEqual(['ideas'])
  )
})

test('createNote does nothing in the trash', async () => {
  useNavigationStore().show({ kind: 'trash' })
  const { result } = withSetup(useNoteActions)

  await result.createNote()

  expect(useNavigationStore().openNoteId).toBeNull()
  expect(useNotesStore().all).toHaveLength(0)
})

test('createNoteInWindow opens the new note in its own window, not in this one', async () => {
  const openWindow = vi.fn().mockResolvedValue(undefined)
  const { result } = withSetup(useNoteActions)

  await result.createNoteInWindow(openWindow)

  await eventually(() => expect(useNotesStore().all).toHaveLength(1))
  const created = useNotesStore().all[0]
  expect(openWindow).toHaveBeenCalledWith(created?.id)
  expect(created?.notebook_id).toBe(inboxId)
  expect(useNavigationStore().openNoteId).toBeNull()
})

test('createNoteInWindow uses the viewed notebook', async () => {
  const workId = (await useNotebooksStore().create({ name: 'Work', parentId: null })).id
  await eventually(() => expect(useNotebooksStore().byId.has(workId)).toBe(true))
  useNavigationStore().show({ kind: 'notebook', id: workId })
  const openWindow = vi.fn().mockResolvedValue(undefined)
  const { result } = withSetup(useNoteActions)

  await result.createNoteInWindow(openWindow)

  await eventually(() => expect(useNotesStore().all[0]?.notebook_id).toBe(workId))
})

test('createNoteInWindow opens no window in the trash', async () => {
  useNavigationStore().show({ kind: 'trash' })
  const openWindow = vi.fn()
  const { result } = withSetup(useNoteActions)

  await result.createNoteInWindow(openWindow)

  expect(openWindow).not.toHaveBeenCalled()
  expect(useNotesStore().all).toHaveLength(0)
})

test('duplicateNote titles the copy "X (copy)" and opens it', async () => {
  const notes = useNotesStore()
  const source = await notes.create(inboxId)
  await notes.update(source.id, { title: 'Plan' })
  await eventually(() => expect(notes.byId.get(source.id)?.title).toBe('Plan'))
  const { result } = withSetup(useNoteActions)

  await result.duplicateNote(source.id)

  await eventually(() => expect(openedNote()?.title).toBe('Plan (copy)'))
})

test('duplicateNote titles the copy of an untitled note "Untitled (copy)"', async () => {
  const notes = useNotesStore()
  const source = await notes.create(inboxId)
  await eventually(() => expect(notes.byId.has(source.id)).toBe(true))
  const { result } = withSetup(useNoteActions)

  await result.duplicateNote(source.id)

  await eventually(() => expect(openedNote()?.title).toBe('Untitled (copy)'))
})

test('duplicateNote saves the pending draft first, so the copy has the last edits', async () => {
  const notes = useNotesStore()
  const source = await notes.create(inboxId)
  await eventually(() => expect(notes.byId.has(source.id)).toBe(true))
  useLibraryStore().onBeforeStop(() => notes.update(source.id, { body: 'last words' }))
  const { result } = withSetup(useNoteActions)

  await result.duplicateNote(source.id)

  await eventually(async () => expect((await storedNote(openedNote()?.id ?? ''))?.body).toBe('last words'))
})

test('duplicateNote ignores a trashed note', async () => {
  const notes = useNotesStore()
  const source = await notes.create(inboxId)
  await notes.trash([source.id])
  await eventually(() => expect(notes.trashed).toHaveLength(1))
  const { result } = withSetup(useNoteActions)

  await result.duplicateNote(source.id)

  expect(notes.all).toHaveLength(1)
  expect(useNavigationStore().openNoteId).toBeNull()
})

test('duplicateNote ignores an unknown note', async () => {
  const { result } = withSetup(useNoteActions)

  await result.duplicateNote('missing')

  expect(useNotesStore().all).toHaveLength(0)
})

test('restoreNotes takes notes out of the trash', async () => {
  const notes = useNotesStore()
  const source = await notes.create(inboxId)
  await notes.trash([source.id])
  await eventually(() => expect(notes.trashed).toHaveLength(1))
  const { result } = withSetup(useNoteActions)

  await result.restoreNotes([source.id])

  await eventually(() => expect(notes.trashed).toHaveLength(0))
  expect(notes.byId.get(source.id)?.notebook_id).toBe(inboxId)
})

test('restoreNotes sends notes of a deleted notebook to the default one', async () => {
  const notes = useNotesStore()
  const notebooks = useNotebooksStore()
  const workId = (await notebooks.create({ name: 'Work', parentId: null })).id
  const source = await notes.create(workId)
  await notebooks.remove(workId)
  await eventually(() => expect(notes.trashed).toHaveLength(1))
  const { result } = withSetup(useNoteActions)

  await result.restoreNotes([source.id])

  await eventually(() => expect(notes.byId.get(source.id)?.notebook_id).toBe(inboxId))
})

test('emptyTrash deletes trashed notes forever and keeps live ones', async () => {
  const notes = useNotesStore()
  const kept = await notes.create(inboxId)
  const trashed = await notes.create(inboxId)
  await notes.trash([trashed.id])
  await eventually(() => expect(notes.trashed).toHaveLength(1))
  const { result } = withSetup(useNoteActions)

  await result.emptyTrash()

  await eventually(() => expect(notes.all.map((note) => note.id)).toEqual([kept.id]))
})

test('emptyTrash in a workspace keeps the trashed notes of other notebooks', async () => {
  const notes = useNotesStore()
  const workId = (await useNotebooksStore().create({ name: 'Work', parentId: null })).id
  const inside = await notes.create(workId)
  const outside = await notes.create(inboxId)
  await notes.trash([inside.id, outside.id])
  await eventually(() => expect(notes.trashed).toHaveLength(2))
  useNavigationStore().enterWorkspace(workId)
  const { result } = withSetup(useNoteActions)

  await result.emptyTrash()

  await eventually(() => expect(notes.all.map((note) => note.id)).toEqual([outside.id]))
})

test('createNote makes a blank note at once, even when templates exist', async () => {
  const templates = useTemplatesStore()
  await templates.create('Daily', '# Day')
  await eventually(() => expect(templates.all).toHaveLength(1))
  const { result } = withSetup(useNoteActions)

  await result.createNote()

  await eventually(() => expect(openedNote()).toMatchObject({ notebook_id: inboxId, title: '', excerpt: '' }))
  expect(templates.pickerOpen).toBe(false)
})

test('says what was done to notes that may be out of sight', async () => {
  const notes = useNotesStore()
  const ids = [(await notes.create(inboxId)).id, (await notes.create(inboxId)).id]
  const work = await useNotebooksStore().create({ name: 'Work', parentId: null })
  await eventually(() => expect(useNotebooksStore().byId.has(work.id)).toBe(true))
  const { result } = withSetup(useNoteActions)
  const said = () => noticeOf('notes')?.text

  await result.moveNotes(ids, work.id)
  expect(said()).toBe('2 notes moved to “Work”')
  await result.setNotesStatus(ids.slice(0, 1), 'active')
  expect(said()).toBe('Status “Active” set on the note')
  await result.tagNotes(ids, 'urgent')
  expect(said()).toBe('Tag “urgent” added to 2 notes')
  await notes.trash(ids)
  await result.restoreNotes(ids)
  expect(said()).toBe('2 notes restored')
})

test('says nothing when nothing was done', async () => {
  const note = await useNotesStore().create(inboxId)
  const { result } = withSetup(useNoteActions)

  await result.moveNotes([note.id], 'missing')
  await result.setNotesStatus([], 'active')
  await result.tagNotes([note.id], '  ')
  await result.restoreNotes([])

  expect(noticeOf('notes')).toBeUndefined()
})
