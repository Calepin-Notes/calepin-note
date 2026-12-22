import { afterEach, beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import NewNoteFab from './NewNoteFab.vue'

let inboxId: string
beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

test('creates a note in the default notebook and opens it', async () => {
  const wrapper = mountWithStores(NewNoteFab)

  await wrapper.get('button[aria-label="New note"]').trigger('click')

  await eventually(() => expect(useNotesStore().all).toHaveLength(1))
  expect(useNotesStore().all[0]?.notebook_id).toBe(inboxId)
  await eventually(() => expect(useNavigationStore().openNoteId).toBe(useNotesStore().all[0]?.id))
})

test('waits for a notebook to put the note in', async () => {
  await cleanUpLibraryTest()
  setActivePinia(createPinia())

  const wrapper = mountWithStores(NewNoteFab)

  expect(wrapper.get('button').attributes('disabled')).toBeDefined()
})
