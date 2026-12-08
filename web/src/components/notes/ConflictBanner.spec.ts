import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  buttonByText,
  cleanUpLibraryTest,
  conflictFixture,
  mountWithStores,
  startLibraryWithInbox,
} from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useSyncStore } from '@/stores/sync'
import ConflictBanner from './ConflictBanner.vue'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

test('opens the original note', async () => {
  const original = await useNotesStore().create(inboxId)
  await eventually(() => expect(useNotesStore().byId.has(original.id)).toBe(true))
  const wrapper = mountWithStores(ConflictBanner, { conflict: conflictFixture('copy-1', original.id) })

  await buttonByText(wrapper, 'Open the original').trigger('click')

  expect(useNavigationStore().openNoteId).toBe(original.id)
})

test('marks the conflict resolved', async () => {
  const sync = useSyncStore()
  const resolve = vi.spyOn(sync, 'markConflictResolved').mockResolvedValue()
  const wrapper = mountWithStores(ConflictBanner, { conflict: conflictFixture('copy-1') })

  await buttonByText(wrapper, 'Mark as resolved').trigger('click')

  expect(resolve).toHaveBeenCalledWith('conflict-copy-1')
})

test('says when the original is gone and offers no way to open it', () => {
  const wrapper = mountWithStores(ConflictBanner, { conflict: conflictFixture('copy-1', 'missing') })

  expect(wrapper.text()).toContain('The original no longer exists.')
  expect(wrapper.findAll('button').map((button) => button.text())).toEqual(['Mark as resolved'])
})

test('says when the original is in the trash and offers no way to open it', async () => {
  const notes = useNotesStore()
  const original = await notes.create(inboxId)
  await notes.trash([original.id])
  await eventually(() => expect(notes.byId.get(original.id)?.trashed_at).not.toBeNull())

  const wrapper = mountWithStores(ConflictBanner, { conflict: conflictFixture('copy-1', original.id) })

  expect(wrapper.text()).toContain('The original note is in the trash.')
  expect(wrapper.text()).not.toContain('no longer exists')
  expect(wrapper.findAll('button').map((button) => button.text())).toEqual(['Mark as resolved'])
})
