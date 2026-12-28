import { afterEach, beforeEach, expect, test } from 'vitest'
import { buttonByText, cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import NotePanelEmpty from './NotePanelEmpty.vue'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

test('offers to write a note, which opens', async () => {
  const wrapper = mountWithStores(NotePanelEmpty)
  expect(wrapper.text()).toContain('No note is open.')

  await buttonByText(wrapper, 'Create a note').trigger('click')

  await eventually(() => expect(useNavigationStore().openNoteId).not.toBeNull())
})

test('invites to pick a note only when the list has some', async () => {
  const wrapper = mountWithStores(NotePanelEmpty)
  expect(wrapper.text()).not.toContain('Pick a note')

  await useNotesStore().create(inboxId, { title: 'First' })

  await eventually(() => expect(wrapper.text()).toContain('Pick a note in the list, or write a new one.'))
})

test('offers no new note in the trash', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId, { title: 'Old' })
  await notes.trash([note.id])
  useNavigationStore().show({ kind: 'trash' })

  const wrapper = mountWithStores(NotePanelEmpty)

  await eventually(() => expect(wrapper.text()).toContain('Pick a note in the list to read it.'))
  expect(wrapper.find('button').exists()).toBe(false)
})
