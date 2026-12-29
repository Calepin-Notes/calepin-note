import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { buildTree, type NotebookNode } from '@/helpers/notebook_tree'
import { useExportsStore } from '@/stores/exports'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useSyncStore } from '@/stores/sync'
import NotebookTreeItem from './NotebookTreeItem.vue'

let inboxId: string
let workId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  const notebooks = useNotebooksStore()
  const notes = useNotesStore()
  workId = (await notebooks.create({ name: 'Work', parentId: null })).id
  const subId = (await notebooks.create({ name: 'Sub', parentId: workId })).id
  await notes.create(workId)
  await notes.create(subId)
  await notes.create(subId)
  await eventually(() => expect(notes.all).toHaveLength(3))
  await eventually(() => expect(notebooks.all).toHaveLength(3))
})
afterEach(cleanUpLibraryTest)

function nodeOf(id: string): NotebookNode {
  const node = buildTree(useNotebooksStore().all).find((candidate) => candidate.notebook.id === id)
  if (!node) throw new Error('node missing')
  return node
}

function mountItem(id: string) {
  return mountWithStores(NotebookTreeItem, { node: nodeOf(id) })
}

function rowCount(wrapper: ReturnType<typeof mountItem>, index = 0) {
  return wrapper.findAll('[data-testid="notebook-row"]')[index]?.find('[data-testid="sidebar-count"]').text()
}

async function openMenu(wrapper: ReturnType<typeof mountItem>, name: string) {
  await wrapper.get(`button[aria-label="Actions for ${name}"]`).trigger('click')
  return wrapper.findAll('[role="menuitem"]')
}

test('counts the notes of its subnotebooks while collapsed', () => {
  const wrapper = mountItem(workId)

  expect(rowCount(wrapper)).toBe('3')
  expect(wrapper.findAll('[data-testid="notebook-row"]')).toHaveLength(1)
})

test('expanding shows the children and counts only its own notes', async () => {
  const wrapper = mountItem(workId)

  await wrapper.get('button[aria-label="Expand Work"]').trigger('click')

  expect(useNavigationStore().isExpanded(workId)).toBe(true)
  expect(wrapper.findAll('[data-testid="notebook-row"]')).toHaveLength(2)
  expect(rowCount(wrapper, 0)).toBe('1')
  expect(rowCount(wrapper, 1)).toBe('2')
  expect(wrapper.get('[role="treeitem"]').attributes('aria-expanded')).toBe('true')
  expect(wrapper.get('[role="group"]').findAll('[role="treeitem"]')).toHaveLength(1)
})

test('collapses an expanded notebook', async () => {
  useNavigationStore().toggleExpanded(workId)
  const wrapper = mountItem(workId)

  await wrapper.get('button[aria-label="Collapse Work"]').trigger('click')

  expect(useNavigationStore().isExpanded(workId)).toBe(false)
  expect(wrapper.findAll('[data-testid="notebook-row"]')).toHaveLength(1)
})

test('has no expand button without subnotebooks', () => {
  const wrapper = mountItem(inboxId)

  expect(wrapper.find('button[aria-label="Expand Inbox"]').exists()).toBe(false)
  expect(wrapper.get('[role="treeitem"]').attributes('aria-expanded')).toBeUndefined()
  expect(rowCount(wrapper)).toBe('0')
})

test('selecting the row shows the notebook', async () => {
  const wrapper = mountItem(workId)

  await wrapper
    .findAll('button')
    .find((button) => button.text().startsWith('Work3'))
    ?.trigger('click')

  expect(useNavigationStore().view).toEqual({ kind: 'notebook', id: workId })
})

test('hides Set as default and Delete for the default notebook', async () => {
  const wrapper = mountItem(inboxId)

  const items = await openMenu(wrapper, 'Inbox')

  expect(items.map((item) => item.text())).toEqual([
    'New subnotebook',
    'Edit',
    'Move up',
    'Move down',
    'Open as workspace',
    'Export as Markdown (ZIP)',
    'Export as HTML (ZIP)',
    'Copy ID',
  ])
})

test('hides Delete for a notebook whose subnotebook is the default', async () => {
  const notebooks = useNotebooksStore()
  const subId = notebooks.all.find((item) => item.name === 'Sub')?.id ?? ''
  await notebooks.makeDefault(subId)
  await eventually(() => expect(notebooks.defaultNotebook?.id).toBe(subId))
  const wrapper = mountItem(workId)

  const items = await openMenu(wrapper, 'Work')

  expect(items.map((item) => item.text())).not.toContain('Delete')
})

test('offers every action for another notebook', async () => {
  const wrapper = mountItem(workId)

  const items = await openMenu(wrapper, 'Work')

  expect(items.map((item) => item.text())).toEqual([
    'New subnotebook',
    'Edit',
    'Move up',
    'Move down',
    'Set as default',
    'Open as workspace',
    'Export as Markdown (ZIP)',
    'Export as HTML (ZIP)',
    'Copy ID',
    'Delete',
  ])
})

test('emits the chosen action with the notebook id', async () => {
  const wrapper = mountItem(workId)
  const items = await openMenu(wrapper, 'Work')

  await items.find((item) => item.text() === 'Edit')?.trigger('click')

  expect(wrapper.emitted('action')).toEqual([['edit', workId]])
})

test('forwards actions chosen on a child', async () => {
  useNavigationStore().toggleExpanded(workId)
  const wrapper = mountItem(workId)

  await wrapper.get('button[aria-label="Actions for Sub"]').trigger('click')
  await wrapper
    .findAll('[role="menuitem"]')
    .find((item) => item.text() === 'Delete')
    ?.trigger('click')

  const subId = useNotebooksStore().all.find((notebook) => notebook.name === 'Sub')?.id
  expect(wrapper.emitted('action')).toEqual([['delete', subId]])
})

test('marks the default notebook with a labelled icon', () => {
  const wrapper = mountItem(inboxId)

  const button = wrapper.findAll('button').find((candidate) => candidate.text().startsWith('Inbox'))
  expect(button?.get('.sr-only').text()).toBe('Default notebook')
  expect(button?.find('[title="Default notebook"]').exists()).toBe(true)
})

test('does not mark another notebook as default', () => {
  const wrapper = mountItem(workId)

  expect(wrapper.text()).not.toContain('Default notebook')
})

test('gives the expand button a compact size and a 44px hit area on a touch screen', () => {
  const wrapper = mountItem(workId)

  expect(wrapper.get('button[aria-label="Expand Work"]').classes()).toEqual(
    expect.arrayContaining([
      'relative',
      'size-5',
      'pointer-coarse:size-8',
      'before:absolute',
      'pointer-coarse:before:-inset-1.5',
    ])
  )
})

test('keeps the drop hint off the whole row', () => {
  const wrapper = mountItem(workId)

  expect(wrapper.get('[data-testid="notebook-row"]').attributes('title')).toBeUndefined()
  expect(wrapper.get('[data-testid="pastel-tile"]').attributes('title')).toBe(
    'Drag to reorder or move into another notebook'
  )
})

test('disables the export items while another export runs', async () => {
  useExportsStore().busy = true
  const wrapper = mountItem(workId)

  const items = await openMenu(wrapper, 'Work')
  await items.find((item) => item.text() === 'Export as Markdown (ZIP)')?.trigger('click')

  const disabled = items
    .filter((item) => item.attributes('aria-disabled') === 'true')
    .map((item) => item.text())
  expect(disabled).toEqual(['Export as Markdown (ZIP)', 'Export as HTML (ZIP)'])
  expect(wrapper.emitted('action')).toBeUndefined()
})

test('enables the export items when no export runs', async () => {
  const wrapper = mountItem(workId)

  const items = await openMenu(wrapper, 'Work')

  expect(items.some((item) => item.attributes('aria-disabled') === 'true')).toBe(false)
})

test('is a tree item named by its notebook and count, at its level', () => {
  useNavigationStore().show({ kind: 'notebook', id: workId })
  const wrapper = mountItem(workId)

  const item = wrapper.get('[role="treeitem"]')
  const name = (item.attributes('aria-labelledby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent)
  expect(name).toEqual(['Work', '3 notes'])
  expect(item.attributes('aria-level')).toBe('1')
  expect(item.attributes('aria-selected')).toBe('true')
  expect(item.attributes('aria-expanded')).toBe('false')
  expect(item.attributes('data-tree-id')).toBe(workId)
})

test('names the default notebook with its badge', () => {
  const wrapper = mountItem(inboxId)

  const ids = (wrapper.get('[role="treeitem"]').attributes('aria-labelledby') ?? '').split(' ')
  expect(ids.map((id) => document.getElementById(id)?.textContent)).toEqual([
    'Inbox',
    'Default notebook',
    'No notes',
  ])
})

test('keeps the inner buttons out of the tab order, the tree item taking the focus', () => {
  const wrapper = mountItem(workId)

  expect(wrapper.get('[role="treeitem"]').attributes('tabindex')).toBe('0')
  expect(wrapper.get('button[aria-label="Expand Work"]').attributes('tabindex')).toBe('-1')
})

test('disables Move up on the first sibling and Move down on the last one', async () => {
  const first = mountWithStores(NotebookTreeItem, { node: nodeOf(inboxId), isFirst: true })
  const last = mountWithStores(NotebookTreeItem, { node: nodeOf(workId), isLast: true })

  const disabledOf = async (wrapper: ReturnType<typeof mountItem>, name: string) =>
    (await openMenu(wrapper, name))
      .filter((item) => item.attributes('aria-disabled') === 'true')
      .map((item) => item.text())
  expect(await disabledOf(first, 'Inbox')).toEqual(['Move up'])
  expect(await disabledOf(last, 'Work')).toEqual(['Move down'])
})

test('marks a notebook the server refused, in its name too, and only that one', async () => {
  useSyncStore().failures = [{ entity: 'notebooks', id: workId, reason: 'invalid', name: 'Work' }]

  const refused = mountItem(workId)
  const synced = mountItem(inboxId)

  const badge = refused.get('[data-testid="not-synced-badge"]')
  expect(badge.text()).toBe('Not synced')
  expect(refused.get('[role="treeitem"]').attributes('aria-labelledby')?.split(' ')).toContain(
    badge.attributes('id')
  )
  expect(synced.find('[data-testid="not-synced-badge"]').exists()).toBe(false)
})
