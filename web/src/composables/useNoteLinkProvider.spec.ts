import { afterEach, beforeEach, expect, test } from 'vitest'
import { nextTick } from 'vue'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useNoteLinkProvider } from './useNoteLinkProvider'

let originId: string

beforeEach(async () => {
  const inboxId = await startLibraryWithInbox()
  const origin = await useNotesStore().create(inboxId, { title: 'Index' })
  await eventually(() => expect(useNotesStore().byId.has(origin.id)).toBe(true))
  originId = origin.id
  useNavigationStore().openNoteId = originId
})
afterEach(cleanUpLibraryTest)

test('creates the linked note with its title in the open note’s notebook, then opens it', async () => {
  const { result: links } = withSetup(useNoteLinkProvider)

  const id = links.create('Shopping')

  expect(id).toBeTruthy()
  await eventually(() => expect(useNotesStore().byId.get(id ?? '')?.title).toBe('Shopping'))
  await eventually(() => expect(useNavigationStore().openNoteId).toBe(id))
})

test('does not open the new note once the user went to another one', async () => {
  const { result: links } = withSetup(useNoteLinkProvider)

  const id = links.create('Later')
  useNavigationStore().openNoteId = null
  await nextTick()

  await eventually(() => expect(useNotesStore().byId.has(id ?? '')).toBe(true))
  expect(useNavigationStore().openNoteId).toBeNull()
})
