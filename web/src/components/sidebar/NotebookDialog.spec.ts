import { afterEach, beforeEach, expect, test } from 'vitest'
import { nextTick } from 'vue'
import { buttonByText, cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNotebooksStore } from '@/stores/notebooks'
import { useSyncStore } from '@/stores/sync'
import NotebookDialog from './NotebookDialog.vue'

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

function mountDialog(props: { notebookId: string | null; parentId?: string | null }) {
  return mountWithStores(NotebookDialog, { open: true, ...props })
}

function nameInput(wrapper: ReturnType<typeof mountDialog>) {
  return wrapper.get<HTMLInputElement>('input[type="text"]')
}

/** The field showing the parent notebook; opens its list. */
function parentButton(wrapper: ReturnType<typeof mountDialog>) {
  return wrapper.get('button[aria-haspopup="listbox"]')
}

async function parentLabels(wrapper: ReturnType<typeof mountDialog>) {
  await parentButton(wrapper).trigger('click')
  return wrapper.findAll('[role="option"]').map((option) => option.text())
}

test('creates a top-level notebook', async () => {
  const notebooks = useNotebooksStore()
  const wrapper = mountDialog({ notebookId: null })
  expect(wrapper.get('h2').text()).toBe('New notebook')

  await nameInput(wrapper).setValue('Ideas')
  await wrapper.get('input[value="star"]').setValue(true)
  await buttonByText(wrapper, 'Create').trigger('click')

  await eventually(() => expect(notebooks.all).toHaveLength(4))
  const created = notebooks.all.find((notebook) => notebook.name === 'Ideas')
  expect(created?.parent_id).toBeNull()
  expect(created?.icon).toBe('star')
  expect(wrapper.emitted('saved')).toEqual([[created?.id]])
  expect(wrapper.emitted('update:open')).toEqual([[false]])
})

test('creates a notebook under the given parent', async () => {
  const notebooks = useNotebooksStore()
  const wrapper = mountDialog({ notebookId: null, parentId: workId })
  expect(parentButton(wrapper).text()).toBe('Work')

  await nameInput(wrapper).setValue('Projects')
  await buttonByText(wrapper, 'Create').trigger('click')

  await eventually(() => expect(notebooks.all.find((n) => n.name === 'Projects')?.parent_id).toBe(workId))
})

test('cannot create a notebook without a name', async () => {
  const wrapper = mountDialog({ notebookId: null })

  await nameInput(wrapper).setValue('   ')

  expect(buttonByText(wrapper, 'Create').attributes('disabled')).toBeDefined()
})

test('renames an existing notebook', async () => {
  const notebooks = useNotebooksStore()
  const wrapper = mountDialog({ notebookId: workId })
  expect(wrapper.get('h2').text()).toBe('Edit notebook')
  expect(nameInput(wrapper).element.value).toBe('Work')

  await nameInput(wrapper).setValue('Job')
  await buttonByText(wrapper, 'Save').trigger('click')

  await eventually(() => expect(notebooks.byId.get(workId)?.name).toBe('Job'))
  expect(notebooks.all).toHaveLength(3)
  expect(wrapper.emitted('saved')).toEqual([[workId]])
})

test('leaves the edited notebook and its subnotebooks out of the parent options', async () => {
  const wrapper = mountDialog({ notebookId: workId })

  expect(await parentLabels(wrapper)).toEqual(['Top level', 'Inbox'])
})

test('lists every notebook as a parent when creating', async () => {
  const wrapper = mountDialog({ notebookId: null })

  expect(await parentLabels(wrapper)).toEqual(['Top level', 'Inbox', 'Work', 'Work / Sub'])
})

test('finds the parent by typing part of its name', async () => {
  const notebooks = useNotebooksStore()
  const wrapper = mountDialog({ notebookId: null })
  await nameInput(wrapper).setValue('Projects')

  await parentButton(wrapper).trigger('click')
  await wrapper.get('input[role="combobox"]').setValue('sub')
  await wrapper.get('input[role="combobox"]').trigger('keydown', { key: 'Enter' })

  expect(parentButton(wrapper).text()).toBe('Work / Sub')
  expect(wrapper.emitted('saved')).toBeUndefined()
  await buttonByText(wrapper, 'Create').trigger('click')
  await eventually(() => expect(notebooks.all.find((n) => n.name === 'Projects')?.parent_id).toBe(subId))
})

test('moves a notebook under another parent', async () => {
  const notebooks = useNotebooksStore()
  const wrapper = mountDialog({ notebookId: subId })

  await parentButton(wrapper).trigger('click')
  await wrapper.get('input[role="combobox"]').setValue('inbox')
  await wrapper.get('input[role="combobox"]').trigger('keydown', { key: 'Enter' })
  await buttonByText(wrapper, 'Save').trigger('click')

  await eventually(() => expect(notebooks.byId.get(subId)?.parent_id).toBe(inboxId))
})

test('cancel closes without saving', async () => {
  const wrapper = mountDialog({ notebookId: null })

  await nameInput(wrapper).setValue('Ideas')
  await buttonByText(wrapper, 'Cancel').trigger('click')

  expect(wrapper.emitted('update:open')).toEqual([[false]])
  expect(wrapper.emitted('saved')).toBeUndefined()
})

test('limits the name to the server limit', () => {
  expect(nameInput(mountDialog({ notebookId: null })).attributes('maxlength')).toBe('200')
})

test('creates nothing until the first sync has brought the notebooks of the account', async () => {
  const notebooks = useNotebooksStore()
  const sync = useSyncStore()
  sync.initialSyncPending = true
  const wrapper = mountDialog({ notebookId: null })
  await nameInput(wrapper).setValue('Ideas')
  expect(buttonByText(wrapper, 'Create').attributes('disabled')).toBeDefined()
  expect(wrapper.get('[role="status"]').text()).toContain('Loading your notebooks')

  sync.initialSyncPending = false
  await nextTick()

  expect(wrapper.get('[role="status"]').text()).toBe('')
  await buttonByText(wrapper, 'Create').trigger('click')
  await eventually(() => expect(notebooks.all).toHaveLength(4))
})

test('still edits a notebook during the first sync', () => {
  useSyncStore().initialSyncPending = true

  const wrapper = mountDialog({ notebookId: workId })

  expect(buttonByText(wrapper, 'Save').attributes('disabled')).toBeUndefined()
  expect(wrapper.get('[role="status"]').text()).toBe('')
})
