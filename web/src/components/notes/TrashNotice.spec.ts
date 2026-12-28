import { afterEach, beforeEach, expect, test } from 'vitest'
import { buttonByText, cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually, storedNote } from '@/test/library'
import { useNotesStore } from '@/stores/notes'
import { useTrashStore } from '@/stores/trash'
import TrashNotice from './TrashNotice.vue'

let ids: string[]

beforeEach(async () => {
  const inboxId = await startLibraryWithInbox()
  const notes = useNotesStore()
  ids = [(await notes.create(inboxId)).id, (await notes.create(inboxId)).id]
  await eventually(() => expect(notes.all).toHaveLength(2))
})
afterEach(cleanUpLibraryTest)

test('says nothing until a note goes to the trash', () => {
  expect(mountWithStores(TrashNotice).get('[role="status"]').text()).toBe('')
})

test('announces the move and undoes it', async () => {
  const wrapper = mountWithStores(TrashNotice)

  await useTrashStore().trash(ids.slice(0, 1))
  await eventually(() => expect(wrapper.text()).toContain('Note moved to trash'))
  await buttonByText(wrapper, 'Undo').trigger('click')

  await eventually(async () => expect((await storedNote(ids[0] ?? ''))?.trashed_at).toBeNull())
  expect(wrapper.text()).toBe('')
})

test('counts several notes', async () => {
  const wrapper = mountWithStores(TrashNotice)

  await useTrashStore().trash(ids)

  await eventually(() => expect(wrapper.text()).toContain('2 notes moved to trash'))
})
