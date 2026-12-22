import { afterEach, beforeEach, expect, test } from 'vitest'
import type { Note } from '@calepin/shared'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNotesStore } from '@/stores/notes'
import NoteFields from './NoteFields.vue'

let note: Note

beforeEach(async () => {
  const inboxId = await startLibraryWithInbox()
  note = await useNotesStore().create(inboxId)
  await eventually(() => expect(useNotesStore().byId.has(note.id)).toBe(true))
})
afterEach(cleanUpLibraryTest)

test('changes the status of the note', async () => {
  const wrapper = mountWithStores(NoteFields, { note, readOnly: false })

  await wrapper.get('select').setValue('active')

  await eventually(() => expect(useNotesStore().byId.get(note.id)?.status).toBe('active'))
})

test('cannot be changed when read-only', () => {
  const wrapper = mountWithStores(NoteFields, { note, readOnly: true })

  expect(wrapper.get('select').attributes('disabled')).toBeDefined()
  expect(wrapper.get('button[aria-haspopup="listbox"]').attributes('disabled')).toBeDefined()
})
