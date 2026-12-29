import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  buttonByText,
  cleanUpLibraryTest,
  conflictFixture,
  mountWithStores,
  startLibraryWithInbox,
} from '@/test/components'
import { eventually } from '@/test/library'
import { TEST_USER_ID } from '@/db/test_database'
import { stubScreen } from '@/test/media'
import { noteRowEstimate } from '@/composables/useVirtualNoteList'
import { useLocalDatabase } from '@/db/session'
import { buildNote } from '@/helpers/entities'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useTemplatesStore } from '@/stores/templates'
import { useSearchStore } from '@/stores/search'
import { useSyncStore } from '@/stores/sync'
import NoteList from './NoteList.vue'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(async () => {
  await cleanUpLibraryTest()
  vi.restoreAllMocks()
})

async function createNotes(titles: string[]) {
  const notes = useNotesStore()
  const created = await Promise.all(titles.map(() => notes.create(inboxId)))
  await Promise.all(created.map((note, index) => notes.update(note.id, { title: titles[index] ?? '' })))
  await eventually(() => expect(notes.all.filter((note) => note.title !== '')).toHaveLength(titles.length))
  return created.map((note) => note.id)
}

/** Stores many notes at once ("Note 000"…, the newest first in the list). */
async function storeManyNotes(count: number): Promise<void> {
  const notes = Array.from({ length: count }, (_, index) => {
    const number = String(index).padStart(3, '0')
    const now = new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString()
    return buildNote(
      { userId: TEST_USER_ID, id: `note-${number}`, now },
      { notebookId: inboxId, title: `Note ${number}` }
    )
  })
  await useLocalDatabase().notes.bulkPut(notes)
  await eventually(() => expect(useNotesStore().all).toHaveLength(count))
}

function renderedRows(wrapper: ReturnType<typeof mountWithStores>) {
  return wrapper.findAll('[data-testid="note-item"]')
}

/**
 * The test DOM has no layout: the scroller gets a height, room to scroll
 * and a scroll position that `scrollTo` sets and that fires `scroll`. The rows
 * get a height too: measured at 0, they would all fit in view, and the list
 * would render its 300 rows one after the other (issue #406).
 */
function emulateScrolling(wrapper: ReturnType<typeof mountWithStores>): void {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(noteRowEstimate)
  const scroller = wrapper.get('[data-testid="note-list-scroller"]').element as HTMLElement
  let top = 0
  Object.defineProperty(scroller, 'scrollTop', { get: () => top, configurable: true })
  Object.defineProperty(scroller, 'clientHeight', { get: () => 960, configurable: true })
  Object.defineProperty(scroller, 'scrollHeight', { get: () => 100_000, configurable: true })
  scroller.scrollTo = ((options: ScrollToOptions) => {
    top = options.top ?? top
    scroller.dispatchEvent(new Event('scroll'))
  }) as typeof scroller.scrollTo
}

async function mountLongList(): Promise<ReturnType<typeof mountWithStores>> {
  await storeManyNotes(300)
  const wrapper = mountWithStores(NoteList)
  await eventually(() => expect(renderedRows(wrapper).length).toBeGreaterThan(0))
  emulateScrolling(wrapper)
  return wrapper
}

test('renders only the rows in view of a long list, each with its place in the whole', async () => {
  await storeManyNotes(300)

  const wrapper = mountWithStores(NoteList)

  await eventually(() => expect(renderedRows(wrapper).length).toBeGreaterThan(0))
  const rows = renderedRows(wrapper)
  expect(rows.length).toBeLessThan(40)
  expect(rows[0]?.attributes()).toMatchObject({ 'aria-setsize': '300', 'aria-posinset': '1' })
  expect(rows[0]?.text()).toContain('Note 299')
})

test('moves the focus to the next row and to the last one with the keyboard', async () => {
  const wrapper = await mountLongList()
  const first = wrapper.get('[data-index="0"] [data-note-open]')

  await first.trigger('keydown', { key: 'ArrowDown' })
  await eventually(() =>
    expect(document.activeElement).toBe(wrapper.get('[data-index="1"] [data-note-open]').element)
  )
  await wrapper.get('[data-index="1"] [data-note-open]').trigger('keydown', { key: 'End' })

  await eventually(() =>
    expect(document.activeElement?.closest('[data-index]')?.getAttribute('data-index')).toBe('299')
  )
  expect(wrapper.get('[data-index="299"]').text()).toContain('Note 000')
})

test('renders the open note when it is opened from elsewhere (palette, history)', async () => {
  const wrapper = await mountLongList()

  useNavigationStore().openNoteId = 'note-000'

  await eventually(() => expect(wrapper.find('[data-index="299"] [aria-current="true"]').exists()).toBe(true))
  expect(renderedRows(wrapper).length).toBeLessThan(40)
})

test('shows the stored excerpt of each note', async () => {
  const [id] = await createNotes(['First'])
  await useNotesStore().update(id ?? '', { body: '# Heading\nmore' })
  const wrapper = mountWithStores(NoteList)

  await eventually(() => expect(wrapper.get('[data-testid="note-excerpt"]').text()).toBe('Heading'))
})

test('shows the empty state without notes', () => {
  const wrapper = mountWithStores(NoteList)

  expect(wrapper.text()).toContain('No notes here yet.')
  expect(wrapper.find('[data-testid="note-list"]').exists()).toBe(false)
  expect(wrapper.find('input[aria-label="Select all notes"]').exists()).toBe(false)
})

test('shows the empty trash state in the trash', () => {
  useNavigationStore().show({ kind: 'trash' })

  const wrapper = mountWithStores(NoteList)

  expect(wrapper.text()).toContain('The trash is empty.')
})

test('lists the visible notes', async () => {
  await createNotes(['First', 'Second'])

  const wrapper = mountWithStores(NoteList)

  expect(wrapper.findAll('[data-testid="note-item"]')).toHaveLength(2)
})

test('select all checks every note and shows the bulk bar', async () => {
  await createNotes(['First', 'Second'])
  const wrapper = mountWithStores(NoteList)
  expect(wrapper.find('[data-testid="bulk-bar"]').exists()).toBe(false)

  await wrapper.get('input[aria-label="Select all notes"]').setValue(true)

  expect(useNavigationStore().checkedIds.size).toBe(2)
  expect(wrapper.find('[data-testid="bulk-bar"]').exists()).toBe(true)
})

test('opens a note when its title is clicked', async () => {
  const [id] = await createNotes(['First'])
  const wrapper = mountWithStores(NoteList)

  await buttonByText(wrapper, 'First').trigger('click')

  expect(useNavigationStore().openNoteId).toBe(id)
})

test('checks a single note from its checkbox', async () => {
  const [id] = await createNotes(['First', 'Second'])
  const wrapper = mountWithStores(NoteList)

  await wrapper.get('input[aria-label="Select First"]').setValue(true)

  expect([...useNavigationStore().checkedIds]).toEqual([id])
})

function dragTextOf(wrapper: ReturnType<typeof mountWithStores>, title: string, altKey = false) {
  const data = new Map<string, string>()
  const dataTransfer = {
    effectAllowed: 'none',
    setData: (type: string, value: string) => data.set(type, value),
  }
  const row = wrapper.findAll('[data-testid="note-item"]').find((item) => item.text().includes(title))
  return row?.trigger('dragstart', { dataTransfer, altKey }).then(() => data.get('text/plain'))
}

function pressRow(wrapper: ReturnType<typeof mountWithStores>, title: string) {
  return wrapper
    .findAll('[data-testid="note-item"]')
    .find((item) => item.text().includes(title))
    ?.trigger('pointerdown')
}

test('drags a note out as a Markdown link to it', async () => {
  const [id] = await createNotes(['First'])
  const wrapper = mountWithStores(NoteList)

  expect(await dragTextOf(wrapper, 'First')).toBe(`[First](calepin://note/${id})`)
})

test('drags the checked notes out as one link each', async () => {
  const [first, second] = await createNotes(['First', 'Second'])
  const wrapper = mountWithStores(NoteList)
  await wrapper.get('input[aria-label="Select all notes"]').setValue(true)

  const text = await dragTextOf(wrapper, 'First')

  expect(text?.split('\n').sort()).toEqual([
    `[First](calepin://note/${first})`,
    `[Second](calepin://note/${second})`,
  ])
})

test('drags a note out as its Markdown with Option/Alt held once its body is read', async () => {
  const [id = ''] = await createNotes(['Session'])
  await useNotesStore().update(id, { body: 'Run the tests.' })
  const wrapper = mountWithStores(NoteList)

  await pressRow(wrapper, 'Session')

  await eventually(async () =>
    expect(await dragTextOf(wrapper, 'Session', true)).toBe('# Session\n\nRun the tests.')
  )
})

test('drags the checked notes out as their Markdown with Option/Alt held', async () => {
  const [first = '', second = ''] = await createNotes(['First', 'Second'])
  await useNotesStore().update(first, { body: 'One' })
  await useNotesStore().update(second, { body: 'Two' })
  const wrapper = mountWithStores(NoteList)
  await wrapper.get('input[aria-label="Select all notes"]').setValue(true)

  await pressRow(wrapper, 'First')

  await eventually(async () =>
    expect((await dragTextOf(wrapper, 'First', true))?.split('\n\n---\n\n').sort()).toEqual([
      '# First\n\nOne',
      '# Second\n\nTwo',
    ])
  )
})

test('drags a link with Option/Alt held while the body is unread', async () => {
  const [id] = await createNotes(['Session'])
  const wrapper = mountWithStores(NoteList)

  expect(await dragTextOf(wrapper, 'Session', true)).toBe(`[Session](calepin://note/${id})`)
})

test('drags a link with Option/Alt held when the body cannot be read', async () => {
  const [id] = await createNotes(['Session'])
  vi.spyOn(useLibraryStore(), 'readNotes').mockRejectedValue(new Error('closed'))
  const wrapper = mountWithStores(NoteList)

  await pressRow(wrapper, 'Session')

  expect(await dragTextOf(wrapper, 'Session', true)).toBe(`[Session](calepin://note/${id})`)
})

test('drags an untitled note out with the untitled label', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await eventually(() => expect(notes.all).toHaveLength(1))
  const wrapper = mountWithStores(NoteList)

  expect(await dragTextOf(wrapper, 'Untitled')).toBe(`[Untitled](calepin://note/${note.id})`)
})

test('New note creates and opens a note', async () => {
  const wrapper = mountWithStores(NoteList)

  await wrapper.get('[data-testid="new-note"]').trigger('click')

  await eventually(() => expect(useNotesStore().all).toHaveLength(1))
  expect(useNavigationStore().openNoteId).toBe(useNotesStore().all[0]?.id)
})

test('empties the trash after confirmation', async () => {
  const notes = useNotesStore()
  const ids = await createNotes(['First'])
  await notes.trash(ids)
  useNavigationStore().show({ kind: 'trash' })
  const wrapper = mountWithStores(NoteList)
  await eventually(() => expect(wrapper.findAll('[data-testid="note-item"]')).toHaveLength(1))

  await buttonByText(wrapper, 'Empty trash').trigger('click')
  await buttonByText(wrapper, 'Delete forever').trigger('click')

  await eventually(() => expect(notes.all).toHaveLength(0))
})

test('shows the empty conflicts state in the conflicts view', () => {
  useNavigationStore().show({ kind: 'conflicts' })

  const wrapper = mountWithStores(NoteList)

  expect(wrapper.text()).toContain('No conflicts to resolve.')
})

test('lists only conflict copies, with their badge, in the conflicts view', async () => {
  const [copyId] = await createNotes(['Copy', 'Other'])
  useSyncStore().conflicts = [conflictFixture(copyId ?? '')]
  useNavigationStore().show({ kind: 'conflicts' })

  const wrapper = mountWithStores(NoteList)

  await eventually(() => expect(wrapper.findAll('[data-testid="note-item"]')).toHaveLength(1))
  expect(wrapper.get('[data-testid="note-item"]').text()).toContain('Copy')
  expect(wrapper.get('[data-testid="conflict-badge"]').text()).toBe('Conflict')
})

test('lists the search results, and says when there are none', async () => {
  await createNotes(['Groceries', 'Roadmap'])
  const wrapper = mountWithStores(NoteList)
  await eventually(() => expect(wrapper.findAll('[data-testid="note-item"]')).toHaveLength(2))

  useSearchStore().query = 'title:groc'
  await eventually(() => expect(wrapper.findAll('[data-testid="note-item"]')).toHaveLength(1))
  expect(wrapper.get('[data-testid="note-item"] mark').text()).toBe('Groc')

  useSearchStore().query = 'nothing-here '
  await eventually(() => expect(wrapper.text()).toContain('No notes match “nothing-here”.'))
})

test('says the search is running, not that nothing matches, while the index is read', async () => {
  await createNotes(['Groceries', 'Roadmap'])
  const library = useLibraryStore()
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  const read = library.readNotes.bind(library)
  vi.spyOn(library, 'readNotes').mockImplementation(async (ids) => {
    await gate
    return read(ids)
  })
  const wrapper = mountWithStores(NoteList)

  useSearchStore().query = 'groceries'
  await eventually(() => expect(wrapper.get('[data-testid="note-list-empty"]').text()).toBe('Searching…'))

  expect(wrapper.findAll('[data-testid="note-item"]')).toHaveLength(0)
  release()
  await eventually(() => expect(wrapper.findAll('[data-testid="note-item"]')).toHaveLength(1))
})

test('New note creates an empty note at once, even when templates exist', async () => {
  const templates = useTemplatesStore()
  await templates.create('Daily', '# Day')
  await eventually(() => expect(templates.all).toHaveLength(1))
  const wrapper = mountWithStores(NoteList)
  const newNote = wrapper
    .findAll('button')
    .find((button) => button.text() === 'New note' || button.attributes('aria-label') === 'New note')

  await newNote?.trigger('click')

  await eventually(() => expect(useNotesStore().all).toMatchObject([{ title: '', excerpt: '' }]))
  expect(templates.pickerOpen).toBe(false)
})

test('marks the notes that have an active public link, and only those', async () => {
  const [sharedId, revokedId] = await createNotes(['Public', 'Private again'])
  const base = {
    user_id: TEST_USER_ID,
    revision: 1,
    sync_seq: 1,
    created_at: '2026-12-10T10:00:00.000Z',
    updated_at: '2026-12-10T10:00:00.000Z',
    deleted_at: null,
  }
  await useLocalDatabase().shared_notes.bulkPut([
    { ...base, id: 's1', note_id: sharedId ?? '', public_slug: 'AAAAAAAAAAAAAAAAAAAAAA', revoked_at: null },
    {
      ...base,
      id: 's2',
      note_id: revokedId ?? '',
      public_slug: 'BBBBBBBBBBBBBBBBBBBBBB',
      revoked_at: '2026-12-10T11:00:00.000Z',
    },
  ])

  const wrapper = mountWithStores(NoteList)

  await eventually(() => expect(wrapper.findAll('[data-testid="shared-badge"]')).toHaveLength(1))
  const row = wrapper.findAll('[data-testid="note-item"]').find((item) => item.text().includes('Public'))
  expect(row?.find('[data-testid="shared-badge"]').exists()).toBe(true)
})

test('on a phone, a tap opens the note; in the selection mode it checks it', async () => {
  stubScreen(390)
  const [id] = await createNotes(['First'])
  const navigation = useNavigationStore()
  const wrapper = mountWithStores(NoteList)
  expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false)
  await wrapper.get('[data-note-open]').trigger('click')
  expect(navigation.openNoteId).toBe(id)
  navigation.openNoteId = null

  navigation.setSelecting(true)
  await wrapper.vm.$nextTick()
  await wrapper.get('[data-note-open]').trigger('click')

  expect([...navigation.checkedIds]).toEqual([id])
  expect(navigation.openNoteId).toBeNull()
  expect(wrapper.get('[data-note-open]').attributes('aria-pressed')).toBe('true')
  expect(wrapper.find('[data-testid="bulk-bar"]').exists()).toBe(true)
  vi.unstubAllGlobals()
})
