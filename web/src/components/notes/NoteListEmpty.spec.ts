import { afterEach, beforeEach, expect, test } from 'vitest'
import type { NoteView } from '@/helpers/note_filters'
import { buttonByText, cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useSearchStore } from '@/stores/search'
import NoteListEmpty from './NoteListEmpty.vue'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

test.each<[string, () => NoteView, string, string[]]>([
  ['every note', () => ({ kind: 'all' }), 'No notes here yet.', ['Create a note', 'Import notes']],
  [
    'a notebook',
    () => ({ kind: 'notebook', id: inboxId }),
    'This notebook is empty.',
    ['Create a note', 'Import notes'],
  ],
  ['a tag', () => ({ kind: 'tag', id: 'x' }), 'No notes with this tag.', ['Create a note']],
  ['a status', () => ({ kind: 'status', status: 'active' }), 'No notes with this status.', ['Create a note']],
  ['the trash', () => ({ kind: 'trash' }), 'The trash is empty.', []],
  ['the conflicts', () => ({ kind: 'conflicts' }), 'No conflicts to resolve.', []],
])('says what %s holds, with the actions that fill it', (_name, view, text, actions) => {
  useNavigationStore().show(view())

  const wrapper = mountWithStores(NoteListEmpty)

  expect(wrapper.text()).toContain(text)
  expect(wrapper.findAll('p')).toHaveLength(2)
  expect(wrapper.findAll('button, a').map((action) => action.text())).toEqual(actions)
})

test('creates a note in the viewed notebook', async () => {
  useNavigationStore().show({ kind: 'notebook', id: inboxId })
  const wrapper = mountWithStores(NoteListEmpty)

  await buttonByText(wrapper, 'Create a note').trigger('click')

  await eventually(() => expect(useNotesStore().all.map((note) => note.notebook_id)).toEqual([inboxId]))
})

test('a search without results offers to clear it', async () => {
  const search = useSearchStore()
  search.query = 'nowhere'
  const wrapper = mountWithStores(NoteListEmpty)
  await eventually(() => expect(wrapper.text()).toContain('No notes match “nowhere”.'))

  await buttonByText(wrapper, 'Clear the search').trigger('click')

  expect(search.query).toBe('')
})
