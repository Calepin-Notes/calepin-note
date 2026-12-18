// @vitest-environment jsdom
// jsdom: happy-dom drops the first element DOMPurify returns, which breaks the preview.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { cleanUpLibraryTest, startLibraryWithInbox, testPlugins } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useTemplatesStore } from '@/stores/templates'
import { templateCatalog } from '@/templates_catalog/catalog'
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
})
afterEach(async () => {
  vi.restoreAllMocks()
  wrapper?.unmount()
  wrapper = null
  await cleanUpLibraryTest()
})

async function mountPicker(options: { startsOnGallery?: boolean } = {}): Promise<VueWrapper> {
  wrapper = mount(TemplatePicker, {
    global: { plugins: [...testPlugins(), router] },
    attachTo: document.body,
  })
  useTemplatesStore().openPicker(null, options)
  await flushPromises()
  return wrapper
}

const optionTitles = (picker: VueWrapper) =>
  picker.findAll('[role="option"]').map((option) => option.get('span').text())
const selectedTitle = (picker: VueWrapper) =>
  picker.get('[role="option"][aria-selected="true"]').get('span').text()
const headings = (picker: VueWrapper) =>
  picker.findAll('[role="listbox"] [role="presentation"]').map((heading) => heading.text())
const button = (picker: VueWrapper, text: string) => {
  const found = picker.findAll('button').find((candidate) => candidate.text() === text)
  if (!found) throw new Error(`No button "${text}"`)
  return found
}

async function search(picker: VueWrapper, query: string): Promise<void> {
  await picker.get('input').setValue(query)
}

test('without templates of their own, the user gets the gallery by theme', async () => {
  const picker = await mountPicker()

  expect(picker.find('[data-testid="template-picker-empty"]').exists()).toBe(false)
  expect(optionTitles(picker)).toHaveLength(templateCatalog.en.length)
  expect(headings(picker)[0]).toBe('Gallery · Work and meetings')
  expect(selectedTitle(picker)).toBe('Meeting notes')
  expect(picker.get('[data-testid="template-preview"] h3').text()).toMatch(/^Meeting \d{4}-\d{2}-\d{2}:/)
})

test('the search covers the user templates and the gallery, under their headings', async () => {
  await useTemplatesStore().create('Meeting prep', '# Prep')
  await eventually(() => expect(useTemplatesStore().all).toHaveLength(1))
  const picker = await mountPicker()

  await search(picker, 'meeting')

  // The title match first, then the entries of the theme named "Work and meetings".
  expect(optionTitles(picker)).toEqual([
    'Meeting prep',
    'Meeting notes',
    'One-on-one',
    'Retrospective',
    'Decision record (ADR)',
    'Quarterly goals (OKR)',
  ])
  expect(headings(picker)).toEqual(['My templates', 'Gallery · Work and meetings'])
})

test('using a gallery entry creates the note without copying the entry', async () => {
  const picker = await mountPicker()
  await search(picker, 'bug report')

  await button(picker, 'Use this template').trigger('click')

  const navigation = useNavigationStore()
  await eventually(() => expect(navigation.openNoteId).not.toBeNull())
  await eventually(() =>
    expect(useNotesStore().byId.get(navigation.openNoteId ?? '')).toMatchObject({ status: 'active' })
  )
  expect(useNotesStore().byId.get(navigation.openNoteId ?? '')?.title).toMatch(/^Bug:/)
  expect(useTemplatesStore().all).toEqual([])
  expect(useTemplatesStore().pickerOpen).toBe(false)
})

test('"Add to my templates" copies the highlighted gallery entry and marks it', async () => {
  const picker = await mountPicker()
  await search(picker, 'recipe')

  await button(picker, 'Add to my templates').trigger('click')

  const templates = useTemplatesStore()
  await eventually(() => expect(templates.all.map((template) => template.catalog_key)).toEqual(['recipe']))
  await eventually(() =>
    expect(picker.find('[role="option"][aria-selected="true"] [data-testid="choice-added"]').exists()).toBe(
      true
    )
  )
  expect(templates.pickerOpen).toBe(true)
})

test('"Add to my templates" is offered for gallery entries only', async () => {
  await useTemplatesStore().create('Daily', '# Day')
  await eventually(() => expect(useTemplatesStore().all).toHaveLength(1))
  const picker = await mountPicker()

  expect(selectedTitle(picker)).toBe('Daily')
  expect(picker.findAll('button').some((candidate) => candidate.text() === 'Add to my templates')).toBe(false)
})

test('opened from the gallery item of the New note menu, it highlights the first gallery entry', async () => {
  await useTemplatesStore().create('Daily', '# Day')
  await eventually(() => expect(useTemplatesStore().all).toHaveLength(1))

  const picker = await mountPicker({ startsOnGallery: true })

  await eventually(() => expect(selectedTitle(picker)).toBe('Meeting notes'))
})

test('the gallery is left out when the user hid it', async () => {
  useTemplatesStore().showGallery = false

  const picker = await mountPicker()

  expect(picker.find('[data-testid="template-picker-empty"]').exists()).toBe(true)
  expect(picker.findAll('[role="option"]')).toHaveLength(0)
})

test('opens with the message it was given', async () => {
  wrapper = mount(TemplatePicker, {
    global: { plugins: [...testPlugins(), router] },
    attachTo: document.body,
  })
  useTemplatesStore().openPicker(null, { errorKey: 'templates.picker.errors.failed' })
  await flushPromises()

  expect(wrapper.get('[data-testid="template-picker-error"]').text()).toBe(
    'The template could not be applied. Try again.'
  )
})

test('keeps the highlighted option in view while the arrows move it', async () => {
  // jsdom has no scrolling: the method is provided for the test.
  const scroll = vi.fn()
  Element.prototype.scrollIntoView = scroll
  const picker = await mountPicker()
  scroll.mockClear()

  await picker.get('input').trigger('keydown', { key: 'ArrowDown' })
  await flushPromises()

  expect(scroll).toHaveBeenCalledWith({ block: 'nearest' })
  expect(scroll.mock.contexts.at(-1)).toBe(picker.get('[role="option"][aria-selected="true"]').element)
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
})

test('announces a copy, and says when it failed', async () => {
  const picker = await mountPicker()
  await search(picker, 'recipe')

  await button(picker, 'Add to my templates').trigger('click')
  await eventually(() =>
    expect(picker.get('[data-testid="template-picker-notice"]').text()).toBe(
      '“Recipe” was added to your templates.'
    )
  )

  vi.spyOn(useTemplatesStore(), 'addFromCatalog').mockRejectedValueOnce(new Error('quota'))
  await button(picker, 'Add to my templates').trigger('click')
  await eventually(() =>
    expect(picker.get('[data-testid="template-picker-error"]').text()).toBe(
      'The template could not be added. Try again.'
    )
  )
})

test('group headings are hidden from screen readers, which read the group names', async () => {
  const picker = await mountPicker()

  const heading = picker.get('[role="listbox"] [role="presentation"]')
  expect(heading.attributes('aria-hidden')).toBe('true')
  expect(picker.get('[role="group"]').attributes('aria-labelledby')).toBe(heading.attributes('id'))
})

test('adding again clears the announcement first, so it is read again', async () => {
  const picker = await mountPicker()
  await search(picker, 'recipe')
  await button(picker, 'Add to my templates').trigger('click')
  await eventually(() => expect(picker.get('[data-testid="template-picker-notice"]').text()).not.toBe(''))
  const pending = Promise.withResolvers<never>()
  vi.spyOn(useTemplatesStore(), 'addFromCatalog').mockReturnValueOnce(pending.promise)

  await button(picker, 'Add to my templates').trigger('click')

  expect(picker.get('[data-testid="template-picker-notice"]').text()).toBe('')
})

test('a double click on "Add to my templates" makes one copy', async () => {
  const picker = await mountPicker()
  await search(picker, 'recipe')
  const pending = Promise.withResolvers<never>()
  const add = vi.spyOn(useTemplatesStore(), 'addFromCatalog').mockReturnValue(pending.promise)

  await button(picker, 'Add to my templates').trigger('click')
  await button(picker, 'Add to my templates').trigger('click')

  expect(add).toHaveBeenCalledTimes(1)
})
