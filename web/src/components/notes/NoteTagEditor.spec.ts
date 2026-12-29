import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNotesStore } from '@/stores/notes'
import { useTagsStore } from '@/stores/tags'
import NoteTagEditor from './NoteTagEditor.vue'

let noteId: string
let otherNoteId: string

beforeEach(async () => {
  const inboxId = await startLibraryWithInbox()
  const notes = useNotesStore()
  noteId = (await notes.create(inboxId)).id
  otherNoteId = (await notes.create(inboxId)).id
  const tags = useTagsStore()
  await tags.addToNotes([otherNoteId], 'project')
  await tags.addToNotes([otherNoteId], 'personal')
  await eventually(() => expect(tags.all).toHaveLength(2))
})
afterEach(cleanUpLibraryTest)

function appliedNames() {
  return useTagsStore()
    .tagsOf(noteId)
    .map((tag) => tag.name)
}

test('shows no applied tags and a closed suggestion list at first', () => {
  const wrapper = mountWithStores(NoteTagEditor, { noteId })

  expect(wrapper.find('[data-testid="note-tags"]').exists()).toBe(false)
  expect(wrapper.get('[role="combobox"]').attributes('aria-expanded')).toBe('false')
})

test('suggests existing tags for a partial name by fuzzy search, prefix matches first', async () => {
  const wrapper = mountWithStores(NoteTagEditor, { noteId })

  await wrapper.get('[role="combobox"]').setValue('pro')

  const options = wrapper.findAll('[role="option"]')
  expect(options.map((option) => option.text())).toEqual(['#project', '#personal'])
  expect(wrapper.get('[role="combobox"]').attributes('aria-expanded')).toBe('true')
})

test('Enter adds the typed tag', async () => {
  const wrapper = mountWithStores(NoteTagEditor, { noteId })
  const input = wrapper.get('[role="combobox"]')

  await input.setValue('fresh')
  await input.trigger('keydown', { key: 'Enter' })

  await eventually(() => expect(appliedNames()).toEqual(['fresh']))
  expect((input.element as HTMLInputElement).value).toBe('')
})

test('keeps what is typed while the previous tag is being saved', async () => {
  const wrapper = mountWithStores(NoteTagEditor, { noteId })
  const input = wrapper.get('[role="combobox"]')

  await input.setValue('first')
  await input.trigger('keydown', { key: 'Enter' })
  expect((input.element as HTMLInputElement).value).toBe('')
  await input.setValue('second')
  await eventually(() => expect(appliedNames()).toEqual(['first']))
  await input.trigger('keydown', { key: 'Enter' })

  await eventually(() => expect(appliedNames()).toEqual(['first', 'second']))
})

test.each([
  { typedMeanwhile: '', left: 'first' },
  { typedMeanwhile: 'second', left: 'second' },
])('leaves "$left" in the field when the tag could not be saved', async ({ typedMeanwhile, left }) => {
  const wrapper = mountWithStores(NoteTagEditor, { noteId })
  const input = wrapper.get('[role="combobox"]')
  const onError = vi.fn()
  wrapper.vm.$.appContext.config.errorHandler = onError
  vi.spyOn(useTagsStore(), 'addToNotes').mockRejectedValue(new Error('disk full'))

  await input.setValue('first')
  void input.trigger('keydown', { key: 'Enter' })
  if (typedMeanwhile) void input.setValue(typedMeanwhile)

  await eventually(() => expect(onError).toHaveBeenCalled())
  expect((input.element as HTMLInputElement).value).toBe(left)
})

test('ArrowDown then Enter adds the highlighted suggestion', async () => {
  const wrapper = mountWithStores(NoteTagEditor, { noteId })
  const input = wrapper.get('[role="combobox"]')

  await input.setValue('p')
  await input.trigger('keydown', { key: 'ArrowDown' })
  expect(wrapper.findAll('[role="option"]')[0]?.attributes('aria-selected')).toBe('true')
  await input.trigger('keydown', { key: 'Enter' })

  await eventually(() => expect(appliedNames()).toEqual(['project']))
})

test('clicking a suggestion adds it', async () => {
  const wrapper = mountWithStores(NoteTagEditor, { noteId })

  await wrapper.get('[role="combobox"]').setValue('proj')
  await wrapper.get('[role="option"]').trigger('mousedown')

  await eventually(() => expect(appliedNames()).toEqual(['project']))
})

test('Escape clears the query', async () => {
  const wrapper = mountWithStores(NoteTagEditor, { noteId })
  const input = wrapper.get('[role="combobox"]')

  await input.setValue('pro')
  await input.trigger('keydown', { key: 'Escape' })

  expect((input.element as HTMLInputElement).value).toBe('')
})

test('ignores Enter on an empty query', async () => {
  const wrapper = mountWithStores(NoteTagEditor, { noteId })

  await wrapper.get('[role="combobox"]').trigger('keydown', { key: 'Enter' })

  expect(useTagsStore().all).toHaveLength(2)
  expect(appliedNames()).toEqual([])
})

test('removes an applied tag', async () => {
  await useTagsStore().addToNotes([noteId], 'project')
  const wrapper = mountWithStores(NoteTagEditor, { noteId })
  await eventually(() => expect(wrapper.find('[data-testid="note-tags"]').exists()).toBe(true))

  await wrapper.get('button[aria-label="Remove tag project"]').trigger('click')

  await eventually(() => expect(appliedNames()).toEqual([]))
})

test('is read-only when disabled', async () => {
  await useTagsStore().addToNotes([noteId], 'project')

  const wrapper = mountWithStores(NoteTagEditor, { noteId, disabled: true })
  await eventually(() => expect(wrapper.text()).toContain('#project'))

  expect(wrapper.find('[role="combobox"]').exists()).toBe(false)
  expect(wrapper.find('button').exists()).toBe(false)
})

test('closes the suggestion list when the field loses focus', async () => {
  const wrapper = mountWithStores(NoteTagEditor, { noteId })
  const input = wrapper.get('[role="combobox"]')
  await input.setValue('pro')

  await input.trigger('blur')

  expect(input.attributes('aria-expanded')).toBe('false')
  expect(wrapper.get('[role="listbox"]').isVisible()).toBe(false)
})

test('opens the suggestion list again on focus', async () => {
  const wrapper = mountWithStores(NoteTagEditor, { noteId })
  const input = wrapper.get('[role="combobox"]')
  await input.setValue('pro')
  await input.trigger('blur')

  await input.trigger('focus')

  expect(input.attributes('aria-expanded')).toBe('true')
})

test('Enter after a blur adds the typed text, not a stale highlight', async () => {
  const wrapper = mountWithStores(NoteTagEditor, { noteId })
  const input = wrapper.get('[role="combobox"]')
  await input.setValue('p')
  await input.trigger('keydown', { key: 'ArrowDown' })
  await input.trigger('blur')

  await input.trigger('keydown', { key: 'Enter' })

  await eventually(() => expect(appliedNames()).toEqual(['p']))
})

test('limits a new tag name to the server limit', () => {
  const wrapper = mountWithStores(NoteTagEditor, { noteId })

  expect(wrapper.get('input[role="combobox"]').attributes('maxlength')).toBe('100')
})
