import { afterEach, beforeEach, expect, test } from 'vitest'
import {
  buttonByText,
  cleanUpLibraryTest,
  dialogButton,
  mountWithStores,
  startLibraryWithInbox,
} from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useTagsStore } from '@/stores/tags'
import NoteBulkBar from './NoteBulkBar.vue'

let inboxId: string
let checkedIds: string[]
let otherId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  const notes = useNotesStore()
  const created = [await notes.create(inboxId), await notes.create(inboxId), await notes.create(inboxId)]
  await eventually(() => expect(notes.all).toHaveLength(3))
  checkedIds = [created[0]?.id ?? '', created[1]?.id ?? '']
  otherId = created[2]?.id ?? ''
  checkedIds.map((id) => useNavigationStore().toggleChecked(id))
})
afterEach(cleanUpLibraryTest)

function noteById(id: string) {
  return useNotesStore().byId.get(id)
}

test('shows how many notes are selected', () => {
  const wrapper = mountWithStores(NoteBulkBar)

  expect(wrapper.text()).toContain('2 selected')
})

test('sets the status of the checked notes only', async () => {
  const wrapper = mountWithStores(NoteBulkBar)

  await wrapper.get('select').setValue('completed')

  await eventually(() =>
    expect(checkedIds.map((id) => noteById(id)?.status)).toEqual(['completed', 'completed'])
  )
  expect(noteById(otherId)?.status).toBe('none')
})

test('moves the checked notes to a notebook', async () => {
  const notebooks = useNotebooksStore()
  const work = await notebooks.create({ name: 'Work', parentId: null })
  const wrapper = mountWithStores(NoteBulkBar)
  await wrapper.get('button[aria-haspopup="listbox"]').trigger('click')
  await wrapper.get('input[aria-autocomplete="list"]').setValue('work')
  await eventually(() => expect(wrapper.findAll('[role="option"]')).toHaveLength(1))

  await wrapper.get('[role="option"]').trigger('mousedown')

  await eventually(() =>
    expect(checkedIds.map((id) => noteById(id)?.notebook_id)).toEqual([work.id, work.id])
  )
  expect(noteById(otherId)?.notebook_id).toBe(inboxId)
})

test('resets the selects after each action so the same choice can be applied again', async () => {
  const wrapper = mountWithStores(NoteBulkBar)
  await wrapper.get('select').setValue('completed')
  await eventually(() => expect(noteById(checkedIds[0] ?? '')?.status).toBe('completed'))

  await eventually(() => expect((wrapper.get('select').element as HTMLSelectElement).value).toBe(''))
})

test('adds a tag to the checked notes', async () => {
  const tags = useTagsStore()
  const wrapper = mountWithStores(NoteBulkBar)

  await wrapper.get('input[type="text"]').setValue('urgent')
  await wrapper.get('form').trigger('submit')

  await eventually(() => expect(tags.tagsOf(checkedIds[1] ?? '').map((tag) => tag.name)).toEqual(['urgent']))
  expect(tags.tagsOf(checkedIds[0] ?? '')).toHaveLength(1)
  expect(tags.tagsOf(otherId)).toHaveLength(0)
  expect((wrapper.get('input[type="text"]').element as HTMLInputElement).value).toBe('')
})

test('moves the checked notes to the trash', async () => {
  const wrapper = mountWithStores(NoteBulkBar)

  await buttonByText(wrapper, 'Move to trash').trigger('click')

  await eventually(() =>
    expect(
      useNotesStore()
        .trashed.map((note) => note.id)
        .toSorted()
    ).toEqual(checkedIds.toSorted())
  )
})

test('clears the selection', async () => {
  const wrapper = mountWithStores(NoteBulkBar)

  await buttonByText(wrapper, 'Clear selection').trigger('click')

  expect(useNavigationStore().checkedIds.size).toBe(0)
})

async function mountInTrash() {
  const notes = useNotesStore()
  const navigation = useNavigationStore()
  await notes.trash(checkedIds)
  navigation.show({ kind: 'trash' })
  await eventually(() => expect(navigation.visibleNotes).toHaveLength(2))
  navigation.setAllChecked(true)
  return mountWithStores(NoteBulkBar)
}

test('offers restore and delete forever in the trash', async () => {
  const wrapper = await mountInTrash()

  expect(wrapper.find('select').exists()).toBe(false)
  expect(buttonByText(wrapper, 'Restore').exists()).toBe(true)
  expect(buttonByText(wrapper, 'Delete forever').exists()).toBe(true)
})

test('restores the checked notes from the trash', async () => {
  const wrapper = await mountInTrash()

  await buttonByText(wrapper, 'Restore').trigger('click')

  await eventually(() => expect(useNotesStore().trashed).toHaveLength(0))
})

test('deletes the checked notes forever after confirmation', async () => {
  const wrapper = await mountInTrash()

  await buttonByText(wrapper, 'Delete forever').trigger('click')
  expect(wrapper.text()).toContain('These 2 notes will be permanently deleted.')
  await dialogButton(wrapper, 'Delete forever').trigger('click')

  await eventually(() => expect(useNotesStore().all.map((note) => note.id)).toEqual([otherId]))
})

test('names the note when only one is checked', async () => {
  await useNotesStore().update(checkedIds[0] ?? '', { title: 'Old plans' })
  const wrapper = await mountInTrash()
  useNavigationStore().toggleChecked(checkedIds[1] ?? '')

  await buttonByText(wrapper, 'Delete forever').trigger('click')

  await eventually(() => expect(wrapper.text()).toContain('“Old plans” will be permanently deleted.'))
})

test('keeps the notes when deletion is cancelled', async () => {
  const wrapper = await mountInTrash()

  await buttonByText(wrapper, 'Delete forever').trigger('click')
  await dialogButton(wrapper, 'Cancel').trigger('click')

  expect(useNotesStore().trashed).toHaveLength(2)
})
