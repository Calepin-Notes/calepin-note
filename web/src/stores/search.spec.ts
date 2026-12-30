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

test.each([
  ['"launch party"', 'The launch party is on, bring drinks'],
  ['drinks "launch party"', 'The launch party is on, bring drinks'],
  ['"launch **party"', 'The launch **party** is on, bring [drinks](https://example.com)'],
])('shows a phrase cut by formatting as it reads: %s', async (query, snippet) => {
  const body = 'The launch **party** is on, bring [drinks](https://example.com)'
  await useNotesStore().update(ids.meeting ?? '', { body })
  await eventually(() => expect(useNotesStore().byId.get(ids.meeting ?? '')?.excerpt).toContain('drinks'))
  const search = useSearchStore()
  search.query = query

  await eventually(() => expect(search.matchingIds).toEqual(new Set([ids.meeting])))
  const note = useNotesStore().byId.get(ids.meeting ?? '')
  expect(note && search.snippetOf(note)).toBe(snippet)
})

/** Holds every body read of the library until `release` is called. */
function gateReads(): () => void {
  const library = useLibraryStore()
  const read = library.readNotes.bind(library)
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  vi.spyOn(library, 'readNotes').mockImplementation(async (noteIds) => {
    await gate
    return read(noteIds)
  })
  return release
}

/** Adds a note while the reads are held, so the index has to read it before searching. */
async function addLaunchNoteDuringBuild(): Promise<void> {
  const notes = useNotesStore()
  const launch = await notes.create(inboxId, { title: 'Launch party' })
  await notes.update(launch.id, { body: 'Launch drinks' })
  await eventually(() => expect(useSearchStore().building).toBe(true))
}

test('keeps the results of the same query while the index reads new bodies', async () => {
  const search = useSearchStore()
  search.query = 'launch'
  await eventually(() => expect(visibleTitles()).toEqual(['Roadmap', 'Weekly meeting']))
  const release = gateReads()

  await addLaunchNoteDuringBuild()

  expect(visibleTitles()).toEqual(['Roadmap', 'Weekly meeting'])
  expect(search.pending).toBe(false)
  release()
  await eventually(() => expect(visibleTitles()).toEqual(['Launch party', 'Roadmap', 'Weekly meeting']))
})

test('shows no result but a pending search when the query changes during a build', async () => {
  const search = useSearchStore()
  search.query = 'launch'
  await eventually(() => expect(visibleTitles()).toEqual(['Roadmap', 'Weekly meeting']))
  const release = gateReads()
  await addLaunchNoteDuringBuild()

  search.query = 'drinks'

  expect(search.matchingIds).toEqual(new Set())
  expect(search.pending).toBe(true)
  release()
  await eventually(() => expect(visibleTitles()).toEqual(['Launch party']))
  expect(search.pending).toBe(false)
})

test('shows no note but a pending search when the first search waits for a cold index', async () => {
  const release = gateReads()
  const search = useSearchStore()

  search.query = 'launch'

  expect(search.building).toBe(true)
  expect(search.matchingIds).toEqual(new Set())
  expect(search.pending).toBe(true)
  expect(visibleTitles()).toEqual([])
  release()
  await eventually(() => expect(visibleTitles()).toEqual(['Roadmap', 'Weekly meeting']))
  expect(search.pending).toBe(false)
})

test('holds the results and reports the library failure when the index reads keep failing', async () => {
  const search = useSearchStore()
  const library = useLibraryStore()
  search.query = 'launch'
  await eventually(() => expect(visibleTitles()).toEqual(['Roadmap', 'Weekly meeting']))
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.spyOn(library, 'readNotes').mockRejectedValue(new Error('read failed'))

  try {
    await addLaunchNoteDuringBuild()
    search.query = 'drinks'
    await vi.advanceTimersByTimeAsync(1000 + 2000)
    expect(search.pending).toBe(true)
    expect(library.failed).toBe(false)
    await vi.advanceTimersByTimeAsync(4000)

    await eventually(() => expect(library.failed).toBe(true))
    expect(search.matchingIds).toEqual(new Set())
  } finally {
    vi.useRealTimers()
  }
})

/** The listed titles, in the order of the list. */
const orderedTitles = () => useNavigationStore().visibleNotes.map((note) => note.title)

async function searchTwoLaunches(): Promise<void> {
  const notes = useNotesStore()
  const plan = await notes.create(inboxId, { title: 'Launch' })
  await notes.update(plan.id, { body: 'Nothing else' })
  await notes.update(ids.meeting ?? '', { body: 'Launch agenda, edited last' })
  useNavigationStore().sortMode = 'title'
  useSearchStore().query = 'launch'
  await eventually(() => expect(orderedTitles()).toEqual(['Launch', 'Roadmap', 'Weekly meeting']))
  await notes.update(plan.id, { title: 'Zero launch' })
  await eventually(() => expect(orderedTitles()).toEqual(['Roadmap', 'Weekly meeting', 'Zero launch']))
}

test('sorts by relevance once chosen, and gives the remembered order back after the search', async () => {
  await searchTwoLaunches()
  const navigation = useNavigationStore()

  navigation.listSort = 'relevance'

  expect(orderedTitles()[0]).toBe('Zero launch')
  expect(navigation.sortMode).toBe('title')
  useSearchStore().clear()
  expect(navigation.listSort).toBe('title')
  expect(orderedTitles()).toEqual(['Groceries', 'Roadmap', 'Weekly meeting', 'Zero launch'])
})

test('another order ends the sort by relevance', async () => {
  await searchTwoLaunches()
  const navigation = useNavigationStore()
  navigation.listSort = 'relevance'

  navigation.listSort = 'title'

  expect(navigation.listSort).toBe('title')
  expect(orderedTitles()).toEqual(['Roadmap', 'Weekly meeting', 'Zero launch'])
})

test('a search without text keeps the remembered order', async () => {
  const navigation = useNavigationStore()
  navigation.listSort = 'relevance'

  useSearchStore().query = 'book:Work/Projects'

  await eventually(() => expect(orderedTitles()).toEqual(['Roadmap']))
  expect(navigation.listSort).toBe('updated')
})

test('forgets the sort by relevance when the library stops (sign-out)', async () => {
  const search = useSearchStore()
  search.byRelevance = true

  useLibraryStore().stop()

  await eventually(() => expect(search.byRelevance).toBe(false))
})
