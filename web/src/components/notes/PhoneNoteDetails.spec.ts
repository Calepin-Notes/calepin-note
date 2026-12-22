import { afterEach, beforeEach, expect, test } from 'vitest'
import type { Note } from '@calepin/shared'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useLayoutStore } from '@/stores/layout'
import { useNotesStore } from '@/stores/notes'
import PhoneNoteDetails from './PhoneNoteDetails.vue'

let note: Note

beforeEach(async () => {
  const inboxId = await startLibraryWithInbox()
  note = await useNotesStore().create(inboxId)
  await eventually(() => expect(useNotesStore().byId.has(note.id)).toBe(true))
})
afterEach(cleanUpLibraryTest)

const mountDetails = (props: Partial<Note> = {}) =>
  mountWithStores(PhoneNoteDetails, { note: { ...note, ...props }, readOnly: false })
const summary = (wrapper: ReturnType<typeof mountDetails>) =>
  wrapper.get('[data-testid="note-details-summary"]').text()

test('folded, tells the notebook and the status in one line', () => {
  const wrapper = mountDetails({ status: 'active' })

  expect(summary(wrapper)).toBe('Inbox · Active')
  expect(wrapper.get('button').attributes('aria-expanded')).toBe('false')
  expect(wrapper.find('select').exists()).toBe(false)
})

test('says nothing of a note without a status', () => {
  expect(summary(mountDetails())).toBe('Inbox')
})

test('unfolds the fields with the date, and remembers it', async () => {
  const wrapper = mountDetails()

  await wrapper.get('button').trigger('click')

  expect(wrapper.find('select').exists()).toBe(true)
  expect(wrapper.text()).toContain('Modified')
  expect(useLayoutStore().noteDetailsOpen).toBe(true)
})
