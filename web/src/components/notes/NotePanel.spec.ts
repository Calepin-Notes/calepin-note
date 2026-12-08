import { afterEach, beforeEach, expect, test } from 'vitest'
import type { Note } from '@calepin/shared'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import NotePanel from './NotePanel.vue'

let inboxId: string
let noteId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  noteId = (await useNotesStore().create(inboxId)).id
  await eventually(() => expect(useNotesStore().byId.has(noteId)).toBe(true))
})
afterEach(cleanUpLibraryTest)

function current(): Note {
  const note = useNotesStore().byId.get(noteId)
  if (!note) throw new Error('note missing')
  return note
}

function titleInput(wrapper: ReturnType<typeof mountWithStores>) {
  return wrapper.get<HTMLInputElement>('input[placeholder="Untitled"]')
}

function openNote() {
  useNavigationStore().openNoteId = noteId
  return mountWithStores(NotePanel)
}

test('shows an empty state without an open note', () => {
  const wrapper = mountWithStores(NotePanel)

  expect(wrapper.text()).toBe('Select a note or create a new one.')
  expect(wrapper.find('[data-testid="note-panel"]').exists()).toBe(false)
})

test('shows an empty state when the open note does not exist', () => {
  useNavigationStore().openNoteId = 'missing'

  const wrapper = mountWithStores(NotePanel)

  expect(wrapper.find('[data-testid="note-panel"]').exists()).toBe(false)
})

test('shows the open note', async () => {
  await useNotesStore().update(noteId, { title: 'Plan', body: 'Steps' })
  await eventually(() => expect(current().title).toBe('Plan'))

  const wrapper = openNote()

  expect(titleInput(wrapper).element.value).toBe('Plan')
  expect(wrapper.get('textarea').element.value).toBe('Steps')
})

test('saves the typed title after a pause', async () => {
  const wrapper = openNote()

  await titleInput(wrapper).setValue('Shopping')

  expect(current().title).toBe('')
  await eventually(() => expect(current().title).toBe('Shopping'))
})

test('saves the typed body after a pause', async () => {
  const wrapper = openNote()

  await wrapper.get('textarea').setValue('Milk')

  await eventually(() => expect(current().body).toBe('Milk'))
})

test('moves the note with the notebook select', async () => {
  const work = await useNotebooksStore().create({ name: 'Work', parentId: null })
  const wrapper = openNote()
  await eventually(() => expect(wrapper.findAll('select')[0]?.findAll('option')).toHaveLength(2))

  await wrapper.findAll('select')[0]?.setValue(work.id)

  await eventually(() => expect(current().notebook_id).toBe(work.id))
})

test('changes the status with the status select', async () => {
  const wrapper = openNote()

  await wrapper.findAll('select')[1]?.setValue('on_hold')

  await eventually(() => expect(current().status).toBe('on_hold'))
})

test('is read-only when the note is in the trash', async () => {
  await useNotesStore().trash([noteId])
  await eventually(() => expect(current().trashed_at).not.toBeNull())

  const wrapper = openNote()

  expect(titleInput(wrapper).attributes('readonly')).toBeDefined()
  expect(wrapper.get('textarea').attributes('readonly')).toBeDefined()
  expect(wrapper.find('[role="combobox"]').exists()).toBe(false)
  expect(wrapper.findAll('select').map((select) => select.attributes('disabled'))).toEqual(['', ''])
  expect(wrapper.text()).toContain('In the trash since')
})

test('focuses the title of a blank note once opened', async () => {
  const wrapper = mountWithStores(NotePanel)

  useNavigationStore().openNoteId = noteId

  await eventually(() => expect(document.activeElement).toBe(titleInput(wrapper).element))
})

test('duplicating right after typing copies the last edits', async () => {
  const wrapper = openNote()
  await wrapper.get('textarea').setValue('Milk')
  expect(current().body).toBe('')

  await wrapper.get('button[aria-label="Duplicate"]').trigger('click')

  await eventually(() => expect(useNotesStore().all).toHaveLength(2))
  const copyId = useNavigationStore().openNoteId
  expect(copyId).not.toBe(noteId)
  expect(useNotesStore().byId.get(copyId ?? '')?.body).toBe('Milk')
})

test('duplicating right after typing the title names the copy after it', async () => {
  const wrapper = openNote()
  await wrapper.get('input').setValue('Plan')

  await wrapper.get('button[aria-label="Duplicate"]').trigger('click')

  await eventually(() => expect(useNotesStore().all).toHaveLength(2))
  const copyId = useNavigationStore().openNoteId
  expect(useNotesStore().byId.get(copyId ?? '')?.title).toBe('Plan (copy)')
})
