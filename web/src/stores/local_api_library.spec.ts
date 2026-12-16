import { afterEach, beforeEach, expect, test } from 'vitest'
// Loaded first: the test library installs fake-indexeddb before Dexie is used.
import { eventually, startTestLibrary } from '@/test/library'
import { LocalApiError } from '@/helpers/local_api_routes'
import { useLibraryStore } from './library'
import { useLocalApiLibraryStore } from './local_api_library'
import { useNotebooksStore } from './notebooks'
import { useTagsStore } from './tags'
import { useTemplatesStore } from './templates'

let inboxId: string

beforeEach(async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  await notebooks.ensureDefault('Inbox')
  await eventually(() => expect(notebooks.defaultNotebook).not.toBeNull())
  inboxId = notebooks.defaultNotebook?.id ?? ''
})
afterEach(() => useLibraryStore().stop())

async function refusal(work: () => Promise<unknown>): Promise<LocalApiError> {
  try {
    await work()
  } catch (error) {
    if (error instanceof LocalApiError) return error
  }
  throw new Error('expected a refusal')
}

test('lists the notebooks', () => {
  expect(useLocalApiLibraryStore().listNotebooks()).toEqual({
    notebooks: [{ id: inboxId, name: 'Inbox', parent_id: null, is_default: true }],
  })
})

test('creates a notebook inside the one its parent names', async () => {
  const created = await useLocalApiLibraryStore().createNotebook({ name: 'Ideas', parent: 'inbox' })

  expect(created).toMatchObject({ name: 'Ideas', parent_id: inboxId, is_default: false })
  await eventually(() => expect(useNotebooksStore().byId.has(created.id)).toBe(true))
})

test('renames a notebook', async () => {
  const renamed = await useLocalApiLibraryStore().renameNotebook(inboxId, 'Arrivals')

  expect(renamed.name).toBe('Arrivals')
})

test('renaming a missing notebook answers 404', async () => {
  const error = await refusal(() =>
    useLocalApiLibraryStore().renameNotebook('01890a5d-ac96-774b-bcce-b302099a8057', 'X')
  )

  expect(error.status).toBe(404)
})

test('creates a tag with the color asked for', async () => {
  const created = await useLocalApiLibraryStore().createTag({ name: 'urgent', color: 'rose' })

  expect(created).toMatchObject({ name: 'urgent', color: 'rose' })
  await eventually(() => expect(useLocalApiLibraryStore().listTags().tags).toHaveLength(1))
})

test('refuses a tag name already taken, ignoring case', async () => {
  await useLocalApiLibraryStore().createTag({ name: 'urgent' })
  await eventually(() => expect(useTagsStore().all).toHaveLength(1))

  const error = await refusal(() => useLocalApiLibraryStore().createTag({ name: 'URGENT' }))

  expect(error).toMatchObject({ status: 409, code: 'name_taken' })
  expect(useTagsStore().all).toHaveLength(1)
})

test('lists the templates with their agent instructions', async () => {
  await useTemplatesStore().create('Daily', '<!-- agent: Fill the date -->')

  await eventually(() =>
    expect(useLocalApiLibraryStore().listTemplates().templates).toEqual([
      expect.objectContaining({ title: 'Daily', agent_instructions: ['Fill the date'] }),
    ])
  )
})
