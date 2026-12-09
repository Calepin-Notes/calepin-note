import { afterEach, beforeEach, expect, test, vi } from 'vitest'
// Loaded first: the test library installs fake-indexeddb before Dexie is used.
import { eventually, startTestLibrary } from '@/test/library'
import { deleteLocalDatabase } from '@/db/session'
import { useLibraryStore } from './library'
import { useNavigationStore } from './navigation'
import { useNotebooksStore } from './notebooks'
import { useNotesStore } from './notes'
import { useSearchStore } from './search'
import { useTagsStore } from './tags'

let inboxId: string
let workId: string
let ids: Record<string, string>

beforeEach(async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  const notes = useNotesStore()
  await notebooks.ensureDefault('Inbox')
  await eventually(() => expect(notebooks.defaultNotebook).not.toBeNull())
  inboxId = notebooks.defaultNotebook?.id ?? ''
  workId = (await notebooks.create({ name: 'Work', parentId: null })).id
  const subId = (await notebooks.create({ name: 'Projects', parentId: workId })).id
  const roadmap = await notes.create(subId, { title: 'Roadmap' })
  const groceries = await notes.create(inboxId, { title: 'Groceries' })
  const meeting = await notes.create(workId, { title: 'Weekly meeting' })
  await notes.update(roadmap.id, { body: 'Plan the launch of the café app', status: 'active' })
  await notes.update(groceries.id, { body: 'Coffee for the café' })
  await notes.update(meeting.id, { body: 'Launch agenda' })
  await useTagsStore().addToNotes([groceries.id], 'home')
  ids = { roadmap: roadmap.id, groceries: groceries.id, meeting: meeting.id }
  await eventually(() => expect(notes.all.filter((note) => note.excerpt !== '')).toHaveLength(3))
  await eventually(() => expect(useTagsStore().tagsOf(groceries.id)).toHaveLength(1))
})
afterEach(() => useLibraryStore().stop())

function visibleTitles(): string[] {
  return useNavigationStore()
    .visibleNotes.map((note) => note.title)
    .toSorted()
}

test('finds nothing to narrow without a query', () => {
  const search = useSearchStore()

  expect(search.active).toBe(false)
  expect(search.matchingIds).toBeNull()
  expect(visibleTitles()).toHaveLength(3)
})

test('narrows the list to the notes matching every term, accents ignored', async () => {
  useSearchStore().query = 'cafe launch'

  await eventually(() => expect(visibleTitles()).toEqual(['Roadmap']))
})

test('excludes terms and filters with a minus', async () => {
  useSearchStore().query = 'launch -book:Projects'

  await eventually(() => expect(visibleTitles()).toEqual(['Weekly meeting']))
})

test('combines tag: and status: with the text', async () => {
  const search = useSearchStore()

  search.query = 'tag:home café'
  await eventually(() => expect(visibleTitles()).toEqual(['Groceries']))
  search.query = 'status:active'
  await eventually(() => expect(visibleTitles()).toEqual(['Roadmap']))
})

test('searches within the current view', async () => {
  useNavigationStore().show({ kind: 'notebook', id: inboxId })

  useSearchStore().query = 'café'

  await eventually(() => expect(visibleTitles()).toEqual(['Groceries']))
})

test('book: replaces the notebook of a notebook view, subnotebooks included', async () => {
  useNavigationStore().show({ kind: 'notebook', id: inboxId })

  useSearchStore().query = 'book:work'

  await eventually(() => expect(visibleTitles()).toEqual(['Roadmap', 'Weekly meeting']))
})

test('keeps the query when the view changes', () => {
  const search = useSearchStore()
  search.query = 'launch'

  useNavigationStore().show({ kind: 'notebook', id: workId })

  expect(search.query).toBe('launch')
})

test('searches the trash from the trash view', async () => {
  const notes = useNotesStore()
  await notes.trash([ids.groceries ?? ''])
  await eventually(() => expect(useNotesStore().trashed).toHaveLength(1))
  useNavigationStore().show({ kind: 'trash' })

  useSearchStore().query = 'coffee'

  await eventually(() => expect(visibleTitles()).toEqual(['Groceries']))
})

test('follows edits of the notes', async () => {
  const search = useSearchStore()
  search.query = 'zebra'
  await eventually(() => expect(visibleTitles()).toEqual([]))

  await useNotesStore().update(ids.meeting ?? '', { body: 'A zebra crossing' })

  await eventually(() => expect(visibleTitles()).toEqual(['Weekly meeting']))
})

test('gives a snippet of the body around the first match', async () => {
  const search = useSearchStore()
  const note = useNotesStore().byId.get(ids.roadmap ?? '')
  if (!note) throw new Error('missing note')

  expect(search.snippetOf(note)).toBeNull()
  search.query = 'cafe'
  await eventually(() => expect(search.snippetOf(note)).toBe('Plan the launch of the café app'))
})

test('clears the query', () => {
  const search = useSearchStore()
  search.query = 'launch'

  search.clear()

  expect(search.query).toBe('')
  expect(search.active).toBe(false)
})

test('keeps a focus request for the search field until it is taken', () => {
  const search = useSearchStore()

  search.focusSearch()
  expect(search.focusPending).toBe(true)
  search.focusTaken()

  expect(search.focusPending).toBe(false)
})

test('forgets the query when the library stops (sign-out)', async () => {
  const search = useSearchStore()
  search.query = 'launch'

  await useLibraryStore().stop()

  expect(search.query).toBe('')
})

test('indexes the changes made while no search is active', async () => {
  const search = useSearchStore()

  await useNotesStore().update(ids.groceries ?? '', { body: 'Launch party' })
  await eventually(() => expect(useNotesStore().byId.get(ids.groceries ?? '')?.excerpt).toBe('Launch party'))
  search.query = 'launch'

  await eventually(() => expect(visibleTitles()).toEqual(['Groceries', 'Roadmap', 'Weekly meeting']))
})

test("drops the previous account's notes from the index on account change", async () => {
  const otherUser = '0190c0de-0000-7000-8000-000000000002'
  await deleteLocalDatabase(otherUser)
  const search = useSearchStore()
  search.query = 'launch'
  await eventually(() => expect(search.matchingIds?.size).toBe(2))

  await useLibraryStore().start(otherUser)
  search.query = 'launch'

  await eventually(() => expect(search.matchingIds).toEqual(new Set()))
  await useLibraryStore().stop()
  await deleteLocalDatabase(otherUser)
})

test('keeps snippets in step with the index after an edit', async () => {
  const search = useSearchStore()
  search.query = 'zebra'

  await useNotesStore().update(ids.meeting ?? '', { body: 'A zebra crossing' })
  await eventually(() =>
    expect(useNotesStore().byId.get(ids.meeting ?? '')?.excerpt).toBe('A zebra crossing')
  )
  const note = useNotesStore().byId.get(ids.meeting ?? '')

  await eventually(() => expect(note && search.snippetOf(note)).toBe('A zebra crossing'))
})

test('keeps the previous results while the index reads new bodies', async () => {
  const search = useSearchStore()
  const library = useLibraryStore()
  search.query = 'launch'
  await eventually(() => expect(visibleTitles()).toEqual(['Roadmap', 'Weekly meeting']))
  const read = library.readNotes.bind(library)
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  vi.spyOn(library, 'readNotes').mockImplementation(async (noteIds) => {
    await gate
    return read(noteIds)
  })

  const notes = useNotesStore()
  const launch = await notes.create(inboxId, { title: 'Launch party' })
  await notes.update(launch.id, { body: 'Launch drinks' })
  await eventually(() => expect(search.building).toBe(true))
  search.query = 'drinks'

  expect(visibleTitles()).toEqual(['Roadmap', 'Weekly meeting'])
  release()
  await eventually(() => expect(visibleTitles()).toEqual(['Launch party']))
})
