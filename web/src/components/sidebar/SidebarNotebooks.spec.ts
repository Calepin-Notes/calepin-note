import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, dialogButton, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import SidebarNotebooks from './SidebarNotebooks.vue'

let inboxId: string
let workId: string
let subId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  const notebooks = useNotebooksStore()
  workId = (await notebooks.create({ name: 'Work', parentId: null })).id
  subId = (await notebooks.create({ name: 'Sub', parentId: workId })).id
  await eventually(() => expect(notebooks.all).toHaveLength(3))
})
afterEach(cleanUpLibraryTest)

function rowNames(wrapper: ReturnType<typeof mountWithStores>) {
  return wrapper.findAll('[data-testid="notebook-row"] .truncate').map((label) => label.text())
}

async function chooseAction(wrapper: ReturnType<typeof mountWithStores>, name: string, action: string) {
  await wrapper.get(`button[aria-label="Actions for ${name}"]`).trigger('click')
  await wrapper
    .findAll('[role="menuitem"]')
    .find((item) => item.text() === action)
    ?.trigger('click')
}

test('lists the top-level notebooks', () => {
  const wrapper = mountWithStores(SidebarNotebooks)

  expect(wrapper.get('h2').text()).toBe('Notebooks')
  expect(rowNames(wrapper)).toEqual(['Inbox', 'Work'])
})

test('deletes a notebook after confirmation', async () => {
  const notebooks = useNotebooksStore()
  const wrapper = mountWithStores(SidebarNotebooks)

  await chooseAction(wrapper, 'Work', 'Delete')
  expect(wrapper.text()).toContain('“Work” and its subnotebooks will be deleted.')
  await dialogButton(wrapper, 'Delete').trigger('click')

  await eventually(() => expect(notebooks.all.map((notebook) => notebook.id)).toEqual([inboxId]))
  expect(rowNames(wrapper)).toEqual(['Inbox'])
})

test('keeps the notebook when deletion is cancelled', async () => {
  const wrapper = mountWithStores(SidebarNotebooks)

  await chooseAction(wrapper, 'Work', 'Delete')
  await dialogButton(wrapper, 'Cancel').trigger('click')

  expect(useNotebooksStore().all).toHaveLength(3)
})

test('shows only the workspace subtree', () => {
  useNavigationStore().enterWorkspace(workId)

  const wrapper = mountWithStores(SidebarNotebooks)

  expect(rowNames(wrapper)).toEqual(['Work'])
})

test('opens a notebook as workspace from its menu', async () => {
  const wrapper = mountWithStores(SidebarNotebooks)

  await chooseAction(wrapper, 'Work', 'Open as workspace')

  expect(useNavigationStore().workspaceId).toBe(workId)
  expect(rowNames(wrapper)).toEqual(['Work'])
})

test('makes a notebook the default from its menu', async () => {
  const notebooks = useNotebooksStore()
  const wrapper = mountWithStores(SidebarNotebooks)

  await chooseAction(wrapper, 'Work', 'Set as default')

  await eventually(() => expect(notebooks.defaultNotebook?.id).toBe(workId))
})

test('creates a subnotebook from the menu and shows it', async () => {
  const notebooks = useNotebooksStore()
  const wrapper = mountWithStores(SidebarNotebooks)

  await chooseAction(wrapper, 'Work', 'New subnotebook')
  expect(wrapper.get<HTMLSelectElement>('dialog select').element.value).toBe(workId)
  await wrapper.get('dialog input[type="text"]').setValue('Projects')
  await dialogButton(wrapper, 'Create').trigger('click')

  await eventually(() => expect(notebooks.all).toHaveLength(4))
  const created = notebooks.all.find((notebook) => notebook.name === 'Projects')
  expect(created?.parent_id).toBe(workId)
  expect(useNavigationStore().view).toEqual({ kind: 'notebook', id: created?.id })
})

test('creates new notebooks inside the workspace', async () => {
  useNavigationStore().enterWorkspace(workId)
  const wrapper = mountWithStores(SidebarNotebooks)

  await wrapper.get('button[aria-label="New notebook"]').trigger('click')

  expect(wrapper.get<HTMLSelectElement>('dialog select').element.value).toBe(workId)
})

test('edits a notebook from its menu without changing the view', async () => {
  const notebooks = useNotebooksStore()
  const wrapper = mountWithStores(SidebarNotebooks)

  await chooseAction(wrapper, 'Work', 'Edit')
  await wrapper.get('dialog input[type="text"]').setValue('Job')
  await dialogButton(wrapper, 'Save').trigger('click')

  await eventually(() => expect(notebooks.byId.get(workId)?.name).toBe('Job'))
  expect(useNavigationStore().view).toEqual({ kind: 'all' })
  expect(notebooks.byId.get(subId)?.parent_id).toBe(workId)
})
