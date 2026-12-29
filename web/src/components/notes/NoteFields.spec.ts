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

test('keeps the names of the fields for screen readers when inline', () => {
  const wrapper = mountWithStores(NoteFields, { note, readOnly: false, inline: true })

  const labels = wrapper.findAll('label, span[id$="-label"]')
  expect(labels.map((label) => label.text())).toEqual(['Notebook', 'Status', 'Tags'])
  expect(labels.every((label) => label.classes().includes('sr-only'))).toBe(true)
})

test('shows the names of the fields when stacked (a phone)', () => {
  const wrapper = mountWithStores(NoteFields, { note, readOnly: false })

  const labels = wrapper.findAll('label, span[id$="-label"]')
  expect(labels).toHaveLength(3)
  expect(labels.some((label) => label.classes().includes('sr-only'))).toBe(false)
})
