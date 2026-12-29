import { afterEach, beforeEach, expect, test } from 'vitest'
import { buttonByText, cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useNotesStore } from '@/stores/notes'
import { useTagsStore } from '@/stores/tags'
import TagDialog from './TagDialog.vue'

let noteId: string
let tagId: string

beforeEach(async () => {
  const inboxId = await startLibraryWithInbox()
  noteId = (await useNotesStore().create(inboxId)).id
  const tags = useTagsStore()
  tagId = (await tags.addToNotes([noteId], 'ideas'))?.id ?? ''
  await tags.addToNotes([noteId], 'work')
  await eventually(() => expect(tags.all).toHaveLength(2))
})
afterEach(cleanUpLibraryTest)

function mountDialog(id: string | null = tagId) {
  return mountWithStores(TagDialog, { open: true, tagId: id })
}

function nameInput(wrapper: ReturnType<typeof mountDialog>) {
  return wrapper.get<HTMLInputElement>('input[type="text"]')
}

test('prefills the tag name', () => {
  const wrapper = mountDialog()

  expect(wrapper.get('h2').text()).toBe('Edit tag')
  expect(nameInput(wrapper).element.value).toBe('ideas')
})

test('renames the tag and closes', async () => {
  const wrapper = mountDialog()

  await nameInput(wrapper).setValue('Thoughts')
  await buttonByText(wrapper, 'Save').trigger('click')

  await eventually(() => expect(useTagsStore().byId.get(tagId)?.name).toBe('Thoughts'))
  expect(wrapper.emitted('update:open')).toEqual([[false]])
})

test('checks the current color and saves another one, the name unchanged', async () => {
  const current = useTagsStore().byId.get(tagId)?.color
  const other = current === 'rose' ? 'sun' : 'rose'
  const wrapper = mountDialog()
  const checked = wrapper
    .findAll<HTMLInputElement>('input[type="radio"]')
    .filter((radio) => radio.element.checked)
  expect(checked.map((radio) => radio.element.value)).toEqual([current])

  await wrapper.get(`input[value="${other}"]`).setValue(true)
  await buttonByText(wrapper, 'Save').trigger('click')

  await eventually(() =>
    expect(useTagsStore().byId.get(tagId)).toMatchObject({ name: 'ideas', color: other })
  )
  expect(wrapper.emitted('update:open')).toEqual([[false]])
})

test('names each color', () => {
  const labels = mountDialog().findAll('fieldset label')

  expect(labels.map((label) => label.text())).toEqual(['Mint', 'Lavender', 'Rose', 'Sun'])
})

test('shows an error when another tag has the name', async () => {
  const wrapper = mountDialog()

  await nameInput(wrapper).setValue('WORK')
  await buttonByText(wrapper, 'Save').trigger('click')

  await eventually(() => expect(wrapper.text()).toContain('Another tag already has this name.'))
  expect(nameInput(wrapper).attributes('aria-invalid')).toBe('true')
  expect(useTagsStore().byId.get(tagId)?.name).toBe('ideas')
  expect(wrapper.emitted('update:open')).toBeUndefined()
})

test('asks for confirmation before deleting', async () => {
  const wrapper = mountDialog()

  await buttonByText(wrapper, 'Delete tag').trigger('click')

  expect(wrapper.get('[role="alert"]').text()).toBe(
    'The tag “ideas” will be deleted and removed from every note.'
  )
  expect(buttonByText(wrapper, 'Delete').classes()).toContain('bg-danger')
  // One thing to confirm: the button that saves the name is gone.
  expect(wrapper.findAll('button').map((button) => button.text())).toEqual(['Delete', 'Cancel'])
  expect(useTagsStore().all).toHaveLength(2)
})

test('names the tag as it is, not as it is being typed', async () => {
  const wrapper = mountDialog()
  await nameInput(wrapper).setValue('Something else')

  await buttonByText(wrapper, 'Delete tag').trigger('click')

  expect(wrapper.get('[role="alert"]').text()).toContain('“ideas”')
})

test('deletes the tag after confirmation', async () => {
  const wrapper = mountDialog()

  await buttonByText(wrapper, 'Delete tag').trigger('click')
  await buttonByText(wrapper, 'Delete').trigger('click')

  await eventually(() => expect(useTagsStore().byId.has(tagId)).toBe(false))
  expect(
    useTagsStore()
      .tagsOf(noteId)
      .map((tag) => tag.name)
  ).toEqual(['work'])
  expect(wrapper.emitted('update:open')).toEqual([[false]])
})

test('starts with an empty name without a tag', () => {
  const wrapper = mountDialog(null)

  expect(nameInput(wrapper).element.value).toBe('')
  expect(buttonByText(wrapper, 'Save').attributes('disabled')).toBeDefined()
})

test('limits the name to the server limit', () => {
  expect(nameInput(mountDialog()).attributes('maxlength')).toBe('100')
})
