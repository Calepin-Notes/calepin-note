import { afterEach, beforeEach, expect, test } from 'vitest'
import { buttonByText, cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually, storedNote } from '@/test/library'
import { useNotesStore } from '@/stores/notes'
import TrashedNoteBanner from './TrashedNoteBanner.vue'

let noteId: string

beforeEach(async () => {
  const inboxId = await startLibraryWithInbox()
  noteId = (await useNotesStore().create(inboxId)).id
  await useNotesStore().trash([noteId])
})
afterEach(cleanUpLibraryTest)

test('tells since when the note is in the trash, and restores it', async () => {
  const wrapper = mountWithStores(TrashedNoteBanner, { noteId, trashedAt: '2026-01-15T10:00:00.000Z' })
  expect(wrapper.text()).toContain('In the trash since')

  await buttonByText(wrapper, 'Restore').trigger('click')

  await eventually(async () => expect((await storedNote(noteId))?.trashed_at).toBeNull())
})
