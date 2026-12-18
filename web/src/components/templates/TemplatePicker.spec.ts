// @vitest-environment jsdom
// jsdom: happy-dom drops the first element DOMPurify returns, which breaks the preview.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { cleanUpLibraryTest, startLibraryWithInbox, testPlugins } from '@/test/components'
import { eventually, startTestLibrary } from '@/test/library'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useTemplatesStore } from '@/stores/templates'
import TemplatePicker from './TemplatePicker.vue'

vi.mock('@/markdown/highlighter', () => ({
  cachedHighlight: vi.fn(() => null),
  highlightBlocks: vi.fn(async () => false),
}))

let wrapper: VueWrapper | null = null
let router: Router

beforeEach(async () => {
  await startLibraryWithInbox()
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/settings/:tab', name: 'settings', component: { render: () => null } },
    ],
  })
  await router.push({ name: 'home' })
  // The gallery has its own spec (TemplatePickerGallery.spec.ts).
  useTemplatesStore().showGallery = false
})
afterEach(async () => {
  vi.restoreAllMocks()
  wrapper?.unmount()
  wrapper = null
  await cleanUpLibraryTest()
})

async function mountPicker(): Promise<VueWrapper> {
  wrapper = mount(TemplatePicker, {
    global: { plugins: [...testPlugins(), router] },
    attachTo: document.body,
  })
  useTemplatesStore().openPicker()
  await flushPromises()
  return wrapper
}

async function addTemplates(...entries: [string, string][]): Promise<void> {
  const templates = useTemplatesStore()
  await Promise.all(entries.map(([title, body]) => templates.create(title, body)))
  await eventually(() => expect(templates.all).toHaveLength(entries.length))
}

const optionTitles = (picker: VueWrapper) => picker.findAll('[role="option"]').map((option) => option.text())
const selectedTitle = (picker: VueWrapper) => picker.get('[role="option"][aria-selected="true"]').text()

test('stays closed until the picker is opened', () => {
  wrapper = mount(TemplatePicker, {
    global: { plugins: [...testPlugins(), router] },
    attachTo: document.body,
  })

  expect(wrapper.find('[data-testid="template-picker"]').exists()).toBe(false)
})

test('leads to the settings when there is no template', async () => {
  const picker = await mountPicker()
  expect(picker.text()).toContain('You have no template yet.')

  await picker.get('[data-testid="template-picker-empty"] a').trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.fullPath).toBe('/settings/notes#templates')
  expect(useTemplatesStore().pickerOpen).toBe(false)
})

test('lists the templates and previews the selected one without its agent block', async () => {
  await addTemplates(
    ['Weekly', '# Week\n<!-- agent: secret -->\nPlan'],
    ['Daily', '---\ntitle: Day\n---\n# Today']
  )

  const picker = await mountPicker()

  expect(optionTitles(picker)).toEqual(['Daily', 'Weekly'])
  expect(selectedTitle(picker)).toBe('Daily')
  const preview = picker.get('[data-testid="template-preview"]')
  expect(preview.get('h3').text()).toBe('Day')
  await eventually(() => expect(preview.text()).toContain('Today'))
})

test('filters the list with a fuzzy search and moves the selection with the arrows', async () => {
  await addTemplates(['Weekly review', '# Week'], ['Daily', '# Day'], ['Meeting', '# Meet'])
  const picker = await mountPicker()

  await picker.get('input').setValue('wr')
  expect(optionTitles(picker)).toEqual(['Weekly review'])
  await picker.get('input').setValue('')
  await picker.get('input').trigger('keydown', { key: 'ArrowDown' })
  expect(selectedTitle(picker)).toBe('Meeting')
  await picker.get('input').setValue('zzz')

  expect(picker.text()).toContain('No template matches this search.')
})

test('creates a note from the chosen template and opens it', async () => {
  await addTemplates(['Daily', '---\nstatus: active\n---\n# Today'])
  const picker = await mountPicker()

  await picker.get('input').trigger('keydown', { key: 'Enter' })

  const navigation = useNavigationStore()
  await eventually(() => expect(navigation.openNoteId).not.toBeNull())
  await eventually(() =>
    expect(useNotesStore().byId.get(navigation.openNoteId ?? '')).toMatchObject({
      excerpt: 'Today',
      status: 'active',
    })
  )
  expect(useTemplatesStore().pickerOpen).toBe(false)
})

test('exposes the search field as a combobox pointing at the highlighted option', async () => {
  await addTemplates(['Daily', '# Day'], ['Weekly', '# Week'])
  const picker = await mountPicker()
  const input = picker.get('input')

  await input.trigger('keydown', { key: 'ArrowDown' })

  expect(input.attributes('role')).toBe('combobox')
  expect(input.attributes('aria-expanded')).toBe('true')
  const list = picker.get('[role="listbox"]')
  expect(input.attributes('aria-controls')).toBe(list.attributes('id'))
  const active = picker.get(`#${input.attributes('aria-activedescendant')}`)
  expect(active.text()).toBe('Weekly')
  expect(active.attributes('aria-selected')).toBe('true')
  expect(picker.get(`label[for="${input.attributes('id')}"]`).text()).toBe('Search templates')
})

test('highlights a template when it is clicked', async () => {
  await addTemplates(['Daily', '# Day'], ['Weekly', '# Week'])
  const picker = await mountPicker()

  await picker.findAll('[role="option"]')[1]?.trigger('click')

  expect(selectedTitle(picker)).toBe('Weekly')
})

test('ignores Enter while an input method is composing text', async () => {
  await addTemplates(['Daily', '# Day'])
  const picker = await mountPicker()

  await picker.get('input').trigger('keydown', { key: 'Enter', isComposing: true })
  await picker.get('input').trigger('keydown', { key: 'Enter', keyCode: 229 })
  await flushPromises()

  expect(useTemplatesStore().pickerOpen).toBe(true)
  expect(useNotesStore().all).toEqual([])
})

test('keeps the picker open with a message when there is no notebook for the note', async () => {
  // A library without any notebook (not even the default one).
  await useLibraryStore().stop()
  await startTestLibrary()
  await addTemplates(['Daily', '# Day'])
  const picker = await mountPicker()

  await picker.get('input').trigger('keydown', { key: 'Enter' })
  await flushPromises()

  expect(useTemplatesStore().pickerOpen).toBe(true)
  expect(picker.get('[data-testid="template-picker-error"]').text()).toBe(
    'There is no notebook to create the note in: open a notebook, then try again.'
  )
  expect(useNotesStore().all).toEqual([])
})

test('keeps the picker open with a message when the local database fails', async () => {
  await addTemplates(['Daily', '# Day'])
  const picker = await mountPicker()
  vi.spyOn(useLibraryStore(), 'transact').mockRejectedValue(new Error('QuotaExceededError'))

  await picker.get('input').trigger('keydown', { key: 'Enter' })
  await flushPromises()

  expect(useTemplatesStore().pickerOpen).toBe(true)
  expect(picker.get('[data-testid="template-picker-error"]').attributes('role')).toBe('alert')
  expect(picker.get('[data-testid="template-picker-error"]').text()).toBe(
    'The template could not be applied. Try again.'
  )
})

test('clears the error message when the picker is opened again', async () => {
  await addTemplates(['Daily', '# Day'])
  const picker = await mountPicker()
  vi.spyOn(useLibraryStore(), 'transact').mockRejectedValueOnce(new Error('QuotaExceededError'))
  await picker.get('input').trigger('keydown', { key: 'Enter' })
  await flushPromises()

  useTemplatesStore().closePicker()
  await flushPromises()
  useTemplatesStore().openPicker()
  await flushPromises()

  expect(picker.find('[data-testid="template-picker-error"]').exists()).toBe(false)
})

test('closes the picker when it is unmounted', async () => {
  const picker = await mountPicker()

  picker.unmount()
  wrapper = null

  expect(useTemplatesStore().pickerOpen).toBe(false)
})

test('drops aria-controls while no template matches the search', async () => {
  await addTemplates(['Daily', '# Day'])
  const picker = await mountPicker()

  await picker.get('input').setValue('zzz')

  expect(picker.find('[role="listbox"]').exists()).toBe(false)
  expect(picker.get('input').attributes('aria-controls')).toBeUndefined()
  expect(picker.get('input').attributes('aria-expanded')).toBe('false')
})

/** The picker as the "New note" button opens it. */
async function mountPickerForNewNote(): Promise<VueWrapper> {
  wrapper = mount(TemplatePicker, {
    global: { plugins: [...testPlugins(), router] },
    attachTo: document.body,
  })
  useTemplatesStore().openPicker(null, { offersBlank: true })
  await flushPromises()
  return wrapper
}

test('offers no blank note when opened for a template only', async () => {
  await addTemplates(['Daily', '# Day'])

  const picker = await mountPicker()

  expect(optionTitles(picker)).toEqual(['Daily'])
  expect(picker.find('[data-testid="template-blank-hint"]').exists()).toBe(false)
})

test('opened by New note, offers the blank note first and selected', async () => {
  await addTemplates(['Daily', '# Day'])

  const picker = await mountPickerForNewNote()

  expect(optionTitles(picker)).toEqual(['Blank note', 'Daily'])
  expect(selectedTitle(picker)).toBe('Blank note')
  expect(picker.get('[data-testid="template-blank-hint"]').text()).toBe(
    'An empty note, to start from scratch.'
  )
  expect(picker.find('[data-testid="template-preview"]').exists()).toBe(false)
  expect(picker.findAll('button').some((button) => button.text() === 'Create a blank note')).toBe(true)
})

test('Enter on the blank note creates an empty note, opens it and closes the picker', async () => {
  await addTemplates(['Daily', '# Day'])
  const picker = await mountPickerForNewNote()

  await picker.get('input').trigger('keydown', { key: 'Enter' })

  const navigation = useNavigationStore()
  await eventually(() => expect(navigation.openNoteId).not.toBeNull())
  // The note list follows the database a moment after the note is opened.
  await eventually(() =>
    expect(useNotesStore().byId.get(navigation.openNoteId ?? '')).toMatchObject({ title: '', excerpt: '' })
  )
  await eventually(() => expect(useTemplatesStore().pickerOpen).toBe(false))
})

test('a template is still one arrow away from the blank note', async () => {
  await addTemplates(['Daily', '---\nstatus: active\n---\n# Today'])
  const picker = await mountPickerForNewNote()

  await picker.get('input').trigger('keydown', { key: 'ArrowDown' })
  expect(selectedTitle(picker)).toBe('Daily')
  expect(picker.findAll('button').some((button) => button.text() === 'Use this template')).toBe(true)
  await picker.get('input').trigger('keydown', { key: 'Enter' })

  const navigation = useNavigationStore()
  await eventually(() =>
    expect(useNotesStore().byId.get(navigation.openNoteId ?? '')).toMatchObject({ status: 'active' })
  )
})

test('the search hides the blank note when it does not match', async () => {
  await addTemplates(['Daily', '# Day'])
  const picker = await mountPickerForNewNote()

  await picker.get('input').setValue('dai')

  expect(optionTitles(picker)).toEqual(['Daily'])
})

test('the blank note says there is no notebook to create it in', async () => {
  // A library without any notebook (not even the default one).
  await useLibraryStore().stop()
  await startTestLibrary()
  await addTemplates(['Daily', '# Day'])
  const picker = await mountPickerForNewNote()

  await picker.get('input').trigger('keydown', { key: 'Enter' })
  await flushPromises()

  expect(useTemplatesStore().pickerOpen).toBe(true)
  expect(picker.get('[data-testid="template-picker-error"]').text()).toBe(
    'There is no notebook to create the note in: open a notebook, then try again.'
  )
  expect(useNotesStore().all).toEqual([])
})
