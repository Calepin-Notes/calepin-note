import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { usePaletteStore } from '@/stores/palette'
import { useSyncStore } from '@/stores/sync'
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
    .map((button) => `${button.get('.truncate').text()}${button.get('[data-testid="sidebar-count"]').text()}`)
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

test('the edit action of a tag menu opens the tag dialog', async () => {
  const note = await useNotesStore().create(inboxId)
  await useTagsStore().addToNotes([note.id], 'work')
  const wrapper = mountWithStores(SidebarTags)
  await eventually(() => expect(entries(wrapper)).toHaveLength(1))

  await wrapper.get('button[aria-label="Actions for tag work"]').trigger('click')
  await wrapper.get('[role="menuitem"]').trigger('click')

  expect(wrapper.get('dialog h2').text()).toBe('Edit tag')
  expect(wrapper.get<HTMLInputElement>('dialog input').element.value).toBe('work')
})

test('the tag menu copies the tag id', async () => {
  const writeText = vi.fn(() => Promise.resolve())
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  const note = await useNotesStore().create(inboxId)
  await useTagsStore().addToNotes([note.id], 'work')
  const wrapper = mountWithStores(SidebarTags)
  await eventually(() => expect(entries(wrapper)).toHaveLength(1))
  const tagId = useTagsStore().all[0]?.id

  await wrapper.get('button[aria-label="Actions for tag work"]').trigger('click')
  const copy = wrapper.findAll('[role="menuitem"]').find((item) => item.text() === 'Copy ID')
  await copy?.trigger('click')

  expect(writeText).toHaveBeenCalledWith(tagId)
  vi.unstubAllGlobals()
})

test('the search button opens the palette on tags', async () => {
  const wrapper = mountWithStores(SidebarTags)

  await wrapper.get('button[aria-label="Search tags"]').trigger('click')

  expect(usePaletteStore().open).toBe(true)
  expect(usePaletteStore().initialQuery).toBe('#')
})

test('folds from its title, keeping the search button', async () => {
  const wrapper = mountWithStores(SidebarTags)

  await wrapper.get('h2 button').trigger('click')

  expect(wrapper.get('h2 button').attributes('aria-expanded')).toBe('false')
  expect(wrapper.find('button[aria-label="Search tags"]').exists()).toBe(true)
})

test('is one tab stop, the menu of its row being reachable from there', async () => {
  const note = await useNotesStore().create(inboxId)
  await useTagsStore().addToNotes([note.id], 'ideas')
  await useTagsStore().addToNotes([note.id], 'work')
  const wrapper = mountWithStores(SidebarTags)
  await eventually(() => expect(entries(wrapper)).toHaveLength(2))
  const stops = () =>
    wrapper
      .findAll('li button')
      .filter((button) => button.attributes('tabindex') !== '-1')
      .map((button) => button.attributes('aria-label') ?? button.get('.truncate').text())
  expect(stops()).toEqual(['ideas', 'Actions for tag ideas'])
  wrapper.get<HTMLElement>('[data-roving-id]').element.focus()

  await wrapper.get('[data-roving-id]').trigger('keydown', { key: 'ArrowDown' })

  expect(document.activeElement).toBe(wrapper.findAll('[data-roving-id]')[1]?.element)
  expect(stops()).toEqual(['work', 'Actions for tag work'])

  await wrapper.findAll('[data-roving-id]')[1]?.trigger('keydown', { key: 'i' })
  expect(stops()).toEqual(['ideas', 'Actions for tag ideas'])
})

test('marks a tag the server refused, and only that one', async () => {
  const note = await useNotesStore().create(inboxId)
  const tags = useTagsStore()
  await tags.addToNotes([note.id], 'ideas')
  await tags.addToNotes([note.id], 'work')
  await eventually(() => expect(tags.all).toHaveLength(2))
  const refused = tags.all.find((tag) => tag.name === 'work')
  useSyncStore().failures = [{ entity: 'tags', id: refused?.id ?? '', reason: 'invalid', name: 'work' }]

  const rows = mountWithStores(SidebarTags).findAll('li')

  const marked = rows.filter((row) => row.find('[data-testid="not-synced-badge"]').exists())
  expect(marked.map((row) => row.get('.truncate').text())).toEqual(['work'])
})
