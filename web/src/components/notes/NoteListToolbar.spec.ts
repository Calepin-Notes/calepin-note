import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useSearchStore } from '@/stores/search'
import { stubScreen } from '@/test/media'
import NoteListToolbar from './NoteListToolbar.vue'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

test('shows "All notes" and an empty count by default', () => {
  const wrapper = mountWithStores(NoteListToolbar)

  expect(wrapper.get('[data-testid="list-title"]').text()).toBe('All notes')
  expect(wrapper.get('[data-testid="list-count"]').text()).toBe('No notes')
})

test('counts the notes of the view', async () => {
  const notes = useNotesStore()
  const wrapper = mountWithStores(NoteListToolbar)

  await notes.create(inboxId)
  await notes.create(inboxId)

  await eventually(() => expect(wrapper.get('[data-testid="list-count"]').text()).toBe('2 notes'))
})

test('shows the notebook name in a notebook view', async () => {
  useNavigationStore().show({ kind: 'notebook', id: inboxId })

  const wrapper = mountWithStores(NoteListToolbar)

  expect(wrapper.get('[data-testid="list-title"]').text()).toBe('Inbox')
})

test('emits create from the New note button', async () => {
  const wrapper = mountWithStores(NoteListToolbar)

  await wrapper.get('[data-testid="new-note"]').trigger('click')

  expect(wrapper.get('[data-testid="new-note"]').text()).toBe('New note')
  expect(wrapper.emitted('create')).toHaveLength(1)
})

test('New note waits for a notebook to put the note in', async () => {
  await cleanUpLibraryTest()
  setActivePinia(createPinia())

  const wrapper = mountWithStores(NoteListToolbar)

  expect(wrapper.get('[data-testid="new-note"]').attributes('disabled')).toBeDefined()
})

test('offers no button in an empty trash', () => {
  useNavigationStore().show({ kind: 'trash' })

  const wrapper = mountWithStores(NoteListToolbar)

  expect(wrapper.get('[data-testid="list-title"]').text()).toBe('Trash')
  expect(wrapper.find('[data-testid="list-action"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="new-note"]').exists()).toBe(false)
})

test('offers Empty trash instead of New note when the trash has notes', async () => {
  const notes = useNotesStore()
  await notes.trash([(await notes.create(inboxId)).id])
  useNavigationStore().show({ kind: 'trash' })
  const wrapper = mountWithStores(NoteListToolbar)
  await eventually(() => expect(wrapper.find('[data-testid="list-action"]').exists()).toBe(true))

  await wrapper.get('[data-testid="list-action"]').trigger('click')

  expect(wrapper.get('[data-testid="list-action"]').text()).toBe('Empty trash')
  expect(wrapper.emitted('emptyTrash')).toHaveLength(1)
  expect(wrapper.emitted('create')).toBeUndefined()
})

test('changes the sort mode', async () => {
  const wrapper = mountWithStores(NoteListToolbar)

  await wrapper.get('[data-testid="note-sort"] button').trigger('click')
  await wrapper.findAll('[role="menuitemradio"]')[2]?.trigger('click')

  expect(useNavigationStore().sortMode).toBe('title')
  expect(wrapper.get('[data-testid="note-sort"] button').text()).toBe('Sort by Title')
})

test('offers no button in the conflicts view', () => {
  useNavigationStore().show({ kind: 'conflicts' })

  const wrapper = mountWithStores(NoteListToolbar)

  expect(wrapper.get('[data-testid="list-title"]').text()).toBe('Conflicts')
  expect(wrapper.find('[data-testid="list-action"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="new-note"]').exists()).toBe(false)
})

test('holds the search field, and counts the search results', async () => {
  const notes = useNotesStore()
  await notes.create(inboxId, { title: 'Groceries' })
  await notes.create(inboxId, { title: 'Roadmap' })
  const wrapper = mountWithStores(NoteListToolbar)
  await eventually(() => expect(wrapper.get('[data-testid="list-count"]').text()).toBe('2 notes'))

  await wrapper.get('input[aria-label="Search notes"]').setValue('roadmap')

  await eventually(() => expect(wrapper.get('[data-testid="list-count"]').text()).toBe('1 note'))
})

test('a phone keeps the templates only: the new note button floats elsewhere', () => {
  stubScreen(390)
  const wrapper = mountWithStores(NoteListToolbar)

  expect(wrapper.find('[data-testid="new-note"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="new-note-menu"]').exists()).toBe(true)
  vi.unstubAllGlobals()
})

test('a phone enters the selection mode and leaves it with Done', async () => {
  stubScreen(390)
  await useNotesStore().create(inboxId)
  const wrapper = mountWithStores(NoteListToolbar)
  const start = () => wrapper.find('button[aria-label="Select notes"]')
  await eventually(() => expect(start().exists()).toBe(true))

  await start().trigger('click')

  expect(useNavigationStore().selecting).toBe(true)
  expect(start().exists()).toBe(false)
  await wrapper.get('[data-testid="selection-done"]').trigger('click')
  expect(useNavigationStore().selecting).toBe(false)
  vi.unstubAllGlobals()
})

test('a phone has nothing to select in an empty list', () => {
  stubScreen(390)
  const wrapper = mountWithStores(NoteListToolbar)

  expect(wrapper.find('button[aria-label="Select notes"]').exists()).toBe(false)
  vi.unstubAllGlobals()
})

test('offers the sort by relevance only while a search looks for some text', async () => {
  const wrapper = mountWithStores(NoteListToolbar)
  const offered = async () => {
    await wrapper.get('[data-testid="note-sort"] button').trigger('click')
    const labels = wrapper.findAll('[role="menuitemradio"]').map((item) => item.text())
    await wrapper.get('[data-testid="note-sort"] button').trigger('click')
    return labels
  }

  expect(await offered()).not.toContain('Relevance')
  useSearchStore().query = 'launch'
  expect(await offered()).toContain('Relevance')
  useSearchStore().query = 'tag:home'
  expect(await offered()).not.toContain('Relevance')
})
