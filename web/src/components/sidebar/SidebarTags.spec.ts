import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useTagsStore } from '@/stores/tags'
import SidebarTags from './SidebarTags.vue'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

function entries(wrapper: ReturnType<typeof mountWithStores>) {
  // Visible text: label then count (the spoken count context is left out).
  return wrapper
    .findAll('li button:not([aria-label])')
    .map((button) => `${button.get('.truncate').text()}${button.get('.font-mono').text()}`)
}

test('says there are no tags yet', () => {
  const wrapper = mountWithStores(SidebarTags)

  expect(wrapper.text()).toContain('No tags yet.')
  expect(wrapper.findAll('li')).toHaveLength(0)
})

test('lists the tags with their note counts', async () => {
  const notes = useNotesStore()
  const tags = useTagsStore()
  const [a, b] = [await notes.create(inboxId), await notes.create(inboxId)]
  await tags.addToNotes([a.id, b.id], 'work')
  await tags.addToNotes([a.id], 'ideas')

  const wrapper = mountWithStores(SidebarTags)

  await eventually(() => expect(entries(wrapper)).toEqual(['ideas1', 'work2']))
  expect(wrapper.text()).not.toContain('No tags yet.')
})

test('workspace hides tags unused in it', async () => {
  const notes = useNotesStore()
  const tags = useTagsStore()
  const workId = (await useNotebooksStore().create({ name: 'Work', parentId: null })).id
  const inside = await notes.create(workId)
  const outside = await notes.create(inboxId)
  await tags.addToNotes([inside.id, outside.id], 'shared')
  await tags.addToNotes([outside.id], 'home')
  await eventually(() => expect(useNotebooksStore().byId.has(workId)).toBe(true))
  useNavigationStore().enterWorkspace(workId)

  const wrapper = mountWithStores(SidebarTags)

  await eventually(() => expect(entries(wrapper)).toEqual(['shared1']))
})

test('selecting a tag shows its notes', async () => {
  const note = await useNotesStore().create(inboxId)
  const tag = await useTagsStore().addToNotes([note.id], 'work')
  const wrapper = mountWithStores(SidebarTags)
  await eventually(() => expect(entries(wrapper)).toHaveLength(1))

  await wrapper.get('li button:not([aria-label])').trigger('click')

  expect(useNavigationStore().view).toEqual({ kind: 'tag', id: tag?.id })
})

test('the edit button opens the tag dialog', async () => {
  const note = await useNotesStore().create(inboxId)
  await useTagsStore().addToNotes([note.id], 'work')
  const wrapper = mountWithStores(SidebarTags)
  await eventually(() => expect(entries(wrapper)).toHaveLength(1))

  await wrapper.get('button[aria-label="Actions for tag work"]').trigger('click')

  expect(wrapper.get('dialog h2').text()).toBe('Edit tag')
  expect(wrapper.get<HTMLInputElement>('dialog input').element.value).toBe('work')
})
