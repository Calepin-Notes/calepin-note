import { afterEach, beforeEach, expect, test } from 'vitest'
import {
  buttonByText,
  cleanUpLibraryTest,
  conflictFixture,
  mountWithStores,
  startLibraryWithInbox,
} from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useSearchStore } from '@/stores/search'
import { useSyncStore } from '@/stores/sync'
import NoteList from './NoteList.vue'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

async function createNotes(titles: string[]) {
  const notes = useNotesStore()
  const created = await Promise.all(titles.map(() => notes.create(inboxId)))
  await Promise.all(created.map((note, index) => notes.update(note.id, { title: titles[index] ?? '' })))
  await eventually(() => expect(notes.all.filter((note) => note.title !== '')).toHaveLength(titles.length))
  return created.map((note) => note.id)
}

test('shows the empty state without notes', () => {
  const wrapper = mountWithStores(NoteList)

  expect(wrapper.text()).toContain('No notes here yet.')
  expect(wrapper.find('[data-testid="note-list"]').exists()).toBe(false)
  expect(wrapper.find('input[aria-label="Select all notes"]').exists()).toBe(false)
})

test('shows the empty trash state in the trash', () => {
  useNavigationStore().show({ kind: 'trash' })

  const wrapper = mountWithStores(NoteList)

  expect(wrapper.text()).toContain('The trash is empty.')
})

test('lists the visible notes', async () => {
  await createNotes(['First', 'Second'])

  const wrapper = mountWithStores(NoteList)

  expect(wrapper.findAll('[data-testid="note-item"]')).toHaveLength(2)
})

test('select all checks every note and shows the bulk bar', async () => {
  await createNotes(['First', 'Second'])
  const wrapper = mountWithStores(NoteList)
  expect(wrapper.find('[data-testid="bulk-bar"]').exists()).toBe(false)

  await wrapper.get('input[aria-label="Select all notes"]').setValue(true)

  expect(useNavigationStore().checkedIds.size).toBe(2)
  expect(wrapper.find('[data-testid="bulk-bar"]').exists()).toBe(true)
})

test('opens a note when its title is clicked', async () => {
  const [id] = await createNotes(['First'])
  const wrapper = mountWithStores(NoteList)

  await buttonByText(wrapper, 'First').trigger('click')

  expect(useNavigationStore().openNoteId).toBe(id)
})

test('checks a single note from its checkbox', async () => {
  const [id] = await createNotes(['First', 'Second'])
  const wrapper = mountWithStores(NoteList)

  await wrapper.get('input[aria-label="Select First"]').setValue(true)

  expect([...useNavigationStore().checkedIds]).toEqual([id])
})

test('New note creates and opens a note', async () => {
  const wrapper = mountWithStores(NoteList)

  await buttonByText(wrapper, 'New note').trigger('click')

  await eventually(() => expect(useNotesStore().all).toHaveLength(1))
  expect(useNavigationStore().openNoteId).toBe(useNotesStore().all[0]?.id)
})

test('empties the trash after confirmation', async () => {
  const notes = useNotesStore()
  const ids = await createNotes(['First'])
  await notes.trash(ids)
  useNavigationStore().show({ kind: 'trash' })
  const wrapper = mountWithStores(NoteList)
  await eventually(() => expect(wrapper.findAll('[data-testid="note-item"]')).toHaveLength(1))

  await buttonByText(wrapper, 'Empty trash').trigger('click')
  await buttonByText(wrapper, 'Delete forever').trigger('click')

  await eventually(() => expect(notes.all).toHaveLength(0))
})

test('shows the empty conflicts state in the conflicts view', () => {
  useNavigationStore().show({ kind: 'conflicts' })

  const wrapper = mountWithStores(NoteList)

  expect(wrapper.text()).toContain('No conflicts to resolve.')
})

test('lists only conflict copies, with their badge, in the conflicts view', async () => {
  const [copyId] = await createNotes(['Copy', 'Other'])
  useSyncStore().conflicts = [conflictFixture(copyId ?? '')]
  useNavigationStore().show({ kind: 'conflicts' })

  const wrapper = mountWithStores(NoteList)

  await eventually(() => expect(wrapper.findAll('[data-testid="note-item"]')).toHaveLength(1))
  expect(wrapper.get('[data-testid="note-item"]').text()).toContain('Copy')
  expect(wrapper.get('[data-testid="conflict-badge"]').text()).toBe('Conflict')
})

test('lists the search results, and says when there are none', async () => {
  await createNotes(['Groceries', 'Roadmap'])
  const wrapper = mountWithStores(NoteList)
  await eventually(() => expect(wrapper.findAll('[data-testid="note-item"]')).toHaveLength(2))

  useSearchStore().query = 'title:groc'
  await eventually(() => expect(wrapper.findAll('[data-testid="note-item"]')).toHaveLength(1))
  expect(wrapper.get('[data-testid="note-item"] mark').text()).toBe('Groc')

  useSearchStore().query = 'nothing-here '
  await eventually(() => expect(wrapper.text()).toContain('No notes match “nothing-here”.'))
})
