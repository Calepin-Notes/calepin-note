import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import SidebarStatuses from './SidebarStatuses.vue'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

function entries(wrapper: ReturnType<typeof mountWithStores>) {
  // Visible text: label then count (the spoken count context is left out).
  return wrapper
    .findAll('li button')
    .map((button) => `${button.get('.truncate').text()}${button.get('[data-testid="sidebar-count"]').text()}`)
}

test('lists every filterable status with a zero count', () => {
  const wrapper = mountWithStores(SidebarStatuses)

  expect(wrapper.get('h2').text()).toBe('Status')
  expect(entries(wrapper)).toEqual(['Active0', 'On hold0', 'Completed0', 'Dropped0'])
})

test('counts the notes of each status', async () => {
  const notes = useNotesStore()
  const [a, b, c] = [await notes.create(inboxId), await notes.create(inboxId), await notes.create(inboxId)]
  await notes.setStatus([a.id, b.id], 'active')
  await notes.setStatus([c.id], 'dropped')

  const wrapper = mountWithStores(SidebarStatuses)

  await eventually(() => expect(entries(wrapper)).toEqual(['Active2', 'On hold0', 'Completed0', 'Dropped1']))
})

test('does not count trashed notes', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await notes.setStatus([note.id], 'active')
  await notes.trash([note.id])

  const wrapper = mountWithStores(SidebarStatuses)

  await eventually(() => expect(notes.trashed).toHaveLength(1))
  expect(entries(wrapper)[0]).toBe('Active0')
})

test('counts only the workspace notes', async () => {
  const notes = useNotesStore()
  const workId = (await useNotebooksStore().create({ name: 'Work', parentId: null })).id
  const inside = await notes.create(workId)
  const outside = await notes.create(inboxId)
  await notes.setStatus([inside.id, outside.id], 'completed')
  await eventually(() => expect(useNotebooksStore().byId.has(workId)).toBe(true))
  useNavigationStore().enterWorkspace(workId)

  const wrapper = mountWithStores(SidebarStatuses)

  await eventually(() => expect(entries(wrapper)[2]).toBe('Completed1'))
})

test('selecting a status shows its notes', async () => {
  const wrapper = mountWithStores(SidebarStatuses)

  await wrapper.findAll('li button')[1]?.trigger('click')

  expect(useNavigationStore().view).toEqual({ kind: 'status', status: 'on_hold' })
  expect(wrapper.findAll('li button')[1]?.attributes('aria-current')).toBe('page')
})

test('folds from its title', async () => {
  const wrapper = mountWithStores(SidebarStatuses)

  await wrapper.get('h2 button').trigger('click')

  expect(wrapper.get('h2 button').attributes('aria-expanded')).toBe('false')
})

test('is one tab stop, moved with the arrows', async () => {
  const wrapper = mountWithStores(SidebarStatuses)
  const stops = () =>
    wrapper
      .findAll('li button')
      .flatMap((button, index) => (button.attributes('tabindex') === '-1' ? [] : [index]))
  expect(stops()).toEqual([0])
  wrapper.get<HTMLElement>('li button').element.focus()

  await wrapper.get('li button').trigger('keydown', { key: 'ArrowDown' })

  expect(document.activeElement).toBe(wrapper.findAll('li button')[1]?.element)
  expect(stops()).toEqual([1])
})

test('gives the tab stop to the status shown', () => {
  useNavigationStore().show({ kind: 'status', status: 'completed' })

  const wrapper = mountWithStores(SidebarStatuses)

  expect(wrapper.findAll('li button')[2]?.attributes('tabindex')).toBeUndefined()
  expect(wrapper.findAll('li button')[0]?.attributes('tabindex')).toBe('-1')
})

test('typing the start of a status goes to it', async () => {
  const wrapper = mountWithStores(SidebarStatuses)
  const [first] = wrapper.findAll<HTMLElement>('li button')
  first?.element.focus()

  await first?.trigger('keydown', { key: 'c' })

  expect(document.activeElement?.querySelector('.truncate')?.textContent).toBe('Completed')
})
