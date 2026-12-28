import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, dialogButton, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { usePaletteStore } from '@/stores/palette'
import { useExportsStore } from '@/stores/exports'
import SidebarNotebooks from './SidebarNotebooks.vue'

const downloads = vi.hoisted(() => [] as string[])
vi.mock('@/helpers/download', () => ({
  downloadBlob: (_blob: Blob, fileName: string) => downloads.push(fileName),
}))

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

test('exports a notebook as a Markdown ZIP from its menu', async () => {
  downloads.length = 0
  const wrapper = mountWithStores(SidebarNotebooks)
  await chooseAction(wrapper, 'Work', 'Export as Markdown (ZIP)')
  await eventually(() => expect(downloads).toHaveLength(1))
  expect(downloads[0]).toMatch(/^Work-\d{4}-\d{2}-\d{2}\.zip$/)
})

test('shows a failed notebook export above the tree', async () => {
  useExportsStore().notice = { scope: 'notebook', outcome: 'failure', detail: 'disk full' }
  const wrapper = mountWithStores(SidebarNotebooks)
  await eventually(() => expect(wrapper.get('[role="alert"]').text()).toContain('disk full'))
})

test('copies the notebook id from its menu', async () => {
  const writeText = vi.fn(() => Promise.resolve())
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  const wrapper = mountWithStores(SidebarNotebooks)

  await chooseAction(wrapper, 'Work', 'Copy ID')

  expect(writeText).toHaveBeenCalledWith(workId)
  vi.unstubAllGlobals()
})

function treeItem(wrapper: ReturnType<typeof mountWithStores>, id: string) {
  return wrapper.get(`[role="treeitem"][data-tree-id="${id}"]`)
}

function tabStops(wrapper: ReturnType<typeof mountWithStores>) {
  return wrapper.findAll('[role="treeitem"][tabindex="0"]').map((item) => item.attributes('data-tree-id'))
}

test('is a labelled tree with a single tab stop, on the first row at first', () => {
  const wrapper = mountWithStores(SidebarNotebooks)

  expect(wrapper.get('[role="tree"]').attributes('aria-label')).toBe('Notebooks')
  expect(tabStops(wrapper)).toEqual([inboxId])
})

test('puts the tab stop on the notebook shown', async () => {
  useNavigationStore().show({ kind: 'notebook', id: workId })
  const wrapper = mountWithStores(SidebarNotebooks)
  await wrapper.vm.$nextTick()

  expect(tabStops(wrapper)).toEqual([workId])
})

test('moves the focus and the tab stop with the arrow keys', async () => {
  const wrapper = mountWithStores(SidebarNotebooks)
  ;(treeItem(wrapper, inboxId).element as HTMLElement).focus()

  await treeItem(wrapper, inboxId).trigger('keydown', { key: 'ArrowDown' })

  expect(document.activeElement).toBe(treeItem(wrapper, workId).element)
  expect(tabStops(wrapper)).toEqual([workId])
})

test('expands with Right, goes to the child, and back to the parent with Left', async () => {
  const navigation = useNavigationStore()
  const wrapper = mountWithStores(SidebarNotebooks)

  await treeItem(wrapper, workId).trigger('keydown', { key: 'ArrowRight' })
  expect(navigation.isExpanded(workId)).toBe(true)
  await treeItem(wrapper, workId).trigger('keydown', { key: 'ArrowRight' })
  expect(document.activeElement).toBe(treeItem(wrapper, subId).element)
  await treeItem(wrapper, subId).trigger('keydown', { key: 'ArrowLeft' })
  expect(document.activeElement).toBe(treeItem(wrapper, workId).element)
  await treeItem(wrapper, workId).trigger('keydown', { key: 'ArrowLeft' })

  expect(navigation.isExpanded(workId)).toBe(false)
})

test('shows the notebook on Enter', async () => {
  const wrapper = mountWithStores(SidebarNotebooks)

  await treeItem(wrapper, workId).trigger('keydown', { key: 'Enter' })

  expect(useNavigationStore().view).toEqual({ kind: 'notebook', id: workId })
})

test('ignores the keys of the buttons inside a row', async () => {
  const wrapper = mountWithStores(SidebarNotebooks)

  await wrapper.get('button[aria-label="Actions for Work"]').trigger('keydown', { key: 'Enter' })

  expect(useNavigationStore().view).toEqual({ kind: 'all' })
})

test('reorders with Alt+Up, keeps the focus on the notebook and announces it', async () => {
  const wrapper = mountWithStores(SidebarNotebooks)

  await treeItem(wrapper, workId).trigger('keydown', { key: 'ArrowUp', altKey: true })

  await eventually(() => expect(rowNames(wrapper)).toEqual(['Work', 'Inbox']))
  await eventually(() => expect(document.activeElement).toBe(treeItem(wrapper, workId).element))
  expect(wrapper.get('[data-testid="notebook-tree-status"]').text()).toBe('Work moved to position 1 of 2')
})

test('reorders from the menu with Move down', async () => {
  const wrapper = mountWithStores(SidebarNotebooks)

  await chooseAction(wrapper, 'Inbox', 'Move down')

  await eventually(() => expect(rowNames(wrapper)).toEqual(['Work', 'Inbox']))
  await eventually(() => expect(document.activeElement).toBe(treeItem(wrapper, inboxId).element))
})

test('the search button opens the palette on notebooks', async () => {
  const wrapper = mountWithStores(SidebarNotebooks)

  await wrapper.get('button[aria-label="Search notebooks"]').trigger('click')

  expect(usePaletteStore().open).toBe(true)
  expect(usePaletteStore().initialQuery).toBe('/')
})

test('folds from its title like the other sections, and unfolds on a new notebook', async () => {
  const wrapper = mountWithStores(SidebarNotebooks)
  const title = wrapper.get('h2 button')

  await title.trigger('click')
  expect(title.attributes('aria-expanded')).toBe('false')

  await wrapper.get('button[aria-label="New notebook"]').trigger('click')
  await wrapper.get('dialog input').setValue('Ideas')
  await dialogButton(wrapper, 'Create').trigger('click')

  await eventually(() => expect(rowNames(wrapper)).toContain('Ideas'))
  expect(title.attributes('aria-expanded')).toBe('true')
})
