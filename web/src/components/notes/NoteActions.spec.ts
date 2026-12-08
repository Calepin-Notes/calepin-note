import { afterEach, beforeEach, expect, test } from 'vitest'
import type { Note } from '@calepin/shared'
import { cleanUpLibraryTest, dialogButton, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import NoteActions from './NoteActions.vue'

let noteId: string

beforeEach(async () => {
  const inboxId = await startLibraryWithInbox()
  noteId = (await useNotesStore().create(inboxId)).id
  await eventually(() => expect(useNotesStore().byId.has(noteId)).toBe(true))
})
afterEach(cleanUpLibraryTest)

function current(): Note {
  const note = useNotesStore().byId.get(noteId)
  if (!note) throw new Error('note missing')
  return note
}

function button(wrapper: ReturnType<typeof mountWithStores>, label: string) {
  return wrapper.get(`button[aria-label="${label}"]`)
}

test('pins an unpinned note', async () => {
  const wrapper = mountWithStores(NoteActions, { note: current() })

  await button(wrapper, 'Pin to the top').trigger('click')

  await eventually(() => expect(current().pinned).toBe(true))
})

test('unpins a pinned note', async () => {
  await useNotesStore().update(noteId, { pinned: true })
  await eventually(() => expect(current().pinned).toBe(true))
  const wrapper = mountWithStores(NoteActions, { note: current() })
  expect(button(wrapper, 'Unpin').attributes('aria-pressed')).toBe('true')

  await button(wrapper, 'Unpin').trigger('click')

  await eventually(() => expect(current().pinned).toBe(false))
})

test('moves the note to the trash', async () => {
  const wrapper = mountWithStores(NoteActions, { note: current() })

  await button(wrapper, 'Move to trash').trigger('click')

  await eventually(() => expect(current().trashed_at).not.toBeNull())
})

test('duplicates the note and opens the copy', async () => {
  const wrapper = mountWithStores(NoteActions, { note: current() })

  await button(wrapper, 'Duplicate').trigger('click')

  await eventually(() => expect(useNotesStore().all).toHaveLength(2))
  expect(useNavigationStore().openNoteId).not.toBe(noteId)
})

test('offers only restore and delete forever for a trashed note', async () => {
  await useNotesStore().trash([noteId])
  await eventually(() => expect(current().trashed_at).not.toBeNull())

  const wrapper = mountWithStores(NoteActions, { note: current() })

  expect(wrapper.findAll('button').map((item) => item.attributes('aria-label'))).toEqual([
    'Restore',
    'Delete forever',
  ])
})

test('restores a trashed note', async () => {
  await useNotesStore().trash([noteId])
  await eventually(() => expect(current().trashed_at).not.toBeNull())
  const wrapper = mountWithStores(NoteActions, { note: current() })

  await button(wrapper, 'Restore').trigger('click')

  await eventually(() => expect(current().trashed_at).toBeNull())
})

test('deletes a trashed note forever after confirmation', async () => {
  await useNotesStore().trash([noteId])
  await eventually(() => expect(current().trashed_at).not.toBeNull())
  const wrapper = mountWithStores(NoteActions, { note: current() })

  await button(wrapper, 'Delete forever').trigger('click')
  expect(wrapper.text()).toContain('This note will be permanently deleted.')
  await dialogButton(wrapper, 'Delete forever').trigger('click')

  await eventually(() => expect(useNotesStore().byId.has(noteId)).toBe(false))
})
