import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import {
  buttonByText,
  cleanUpLibraryTest,
  dialogButton,
  mountWithStores,
  startLibraryWithInbox,
  testPlugins,
} from '@/test/components'
import { eventually } from '@/test/library'
import { useShortcutsStore } from '@/stores/shortcuts'
import { useTemplatesStore } from '@/stores/templates'
import { templateCatalog } from '@/templates_catalog/catalog'
import TemplateGallery from './TemplateGallery.vue'

beforeEach(startLibraryWithInbox)
afterEach(cleanUpLibraryTest)

type Wrapper = ReturnType<typeof mountWithStores>

const entryTitles = (wrapper: Wrapper) =>
  wrapper.findAll('[data-testid="gallery-entry"]').map((entry) => entry.get('span').text())
const themeHeadings = (wrapper: Wrapper) => wrapper.findAll('h4').map((heading) => heading.text())
const entry = (wrapper: Wrapper, title: string) => {
  const found = wrapper
    .findAll('[data-testid="gallery-entry"]')
    .find((item) => item.get('span').text() === title)
  if (!found) throw new Error(`No gallery entry "${title}"`)
  return found
}

/** Button with exactly `text` in the gallery entry titled `title`. */
const entryButton = (wrapper: Wrapper, title: string, text: string) => {
  const button = entry(wrapper, title)
    .findAll('button')
    .find((candidate) => candidate.text() === text)
  if (!button) throw new Error(`No button "${text}" in "${title}"`)
  return button
}

test('lists every entry of the interface language, grouped by theme', () => {
  const wrapper = mountWithStores(TemplateGallery)

  expect(entryTitles(wrapper)).toHaveLength(templateCatalog.en.length)
  expect(themeHeadings(wrapper)).toEqual([
    'Work and meetings',
    'Software development',
    'AI agents',
    'Personal and journal',
    'Study and learning',
    'Writing and content',
    'Everyday life',
    'Freelance and business',
  ])
  expect(entry(wrapper, 'Bug report').text()).toContain('steps to reproduce')
})

test('a theme filter keeps only its entries', async () => {
  const wrapper = mountWithStores(TemplateGallery)

  await buttonByText(wrapper, 'Study and learning').trigger('click')

  expect(entryTitles(wrapper)).toEqual(['Lecture notes', 'Reading note', 'Concept note', 'Study sheet'])
  expect(buttonByText(wrapper, 'Study and learning').attributes('aria-pressed')).toBe('true')
  expect(buttonByText(wrapper, 'All').attributes('aria-pressed')).toBe('false')
  await buttonByText(wrapper, 'All').trigger('click')
  expect(entryTitles(wrapper)).toHaveLength(templateCatalog.en.length)
})

test('the search covers titles, descriptions and theme names', async () => {
  const wrapper = mountWithStores(TemplateGallery)
  const search = wrapper.get('input[type="text"]')

  await search.setValue('KEY IDEAS')
  expect(entryTitles(wrapper)).toEqual(['Reading note'])
  await search.setValue('freelance')
  expect(entryTitles(wrapper)).toEqual([
    'Client sheet',
    'Mission brief and quote',
    'Prospect follow-up',
    'Sales call',
  ])
})

test('says when nothing matches', async () => {
  const wrapper = mountWithStores(TemplateGallery)

  await wrapper.get('input[type="text"]').setValue('zzz nothing')

  expect(entryTitles(wrapper)).toEqual([])
  expect(wrapper.get('[data-testid="gallery-no-match"]').text()).toBe(
    'No gallery template matches this search.'
  )
})

test('adds an entry to the user templates and marks it as added', async () => {
  const wrapper = mountWithStores(TemplateGallery)
  expect(entry(wrapper, 'Bug report').find('[data-testid="gallery-added"]').exists()).toBe(false)

  await entryButton(wrapper, 'Bug report', 'Add to my templates').trigger('click')

  const templates = useTemplatesStore()
  await eventually(() =>
    expect(templates.all.map((template) => template.catalog_key)).toEqual(['bug-report'])
  )
  await eventually(() =>
    expect(entry(wrapper, 'Bug report').find('[data-testid="gallery-added"]').text()).toBe('Added')
  )
  expect(templates.all[0]?.title).toBe('Bug report')
  expect(wrapper.get('[data-testid="gallery-notice"]').text()).toBe(
    '“Bug report” was added to your templates.'
  )
})

test('an added entry can be added again', async () => {
  const wrapper = mountWithStores(TemplateGallery)
  await useTemplatesStore().addFromCatalog({ key: 'bug-report', title: 'Bug report', body: '' })
  await eventually(() =>
    expect(entry(wrapper, 'Bug report').find('[data-testid="gallery-added"]').exists()).toBe(true)
  )

  await entryButton(wrapper, 'Bug report', 'Add to my templates').trigger('click')

  await eventually(() => expect(useTemplatesStore().all).toHaveLength(2))
})

test('previews an entry as the note it creates, and adds it from the preview', async () => {
  const wrapper = mountWithStores(TemplateGallery)

  await entryButton(wrapper, 'Reading note', 'Preview').trigger('click')

  const preview = wrapper.get('[data-testid="gallery-preview"]')
  expect(preview.get('h3').text()).toBe('Reading:')
  await dialogButton(wrapper, 'Add to my templates').trigger('click')
  await eventually(() =>
    expect(useTemplatesStore().all.map((template) => template.catalog_key)).toEqual(['reading-note'])
  )
})

test('says when an entry could not be added', async () => {
  const wrapper = mountWithStores(TemplateGallery)
  vi.spyOn(useTemplatesStore(), 'addFromCatalog').mockRejectedValueOnce(new Error('quota'))

  await entryButton(wrapper, 'Bug report', 'Add to my templates').trigger('click')

  await eventually(() =>
    expect(wrapper.get('[data-testid="gallery-error"]').text()).toBe(
      'The template could not be added. Try again.'
    )
  )
  expect(wrapper.get('[data-testid="gallery-notice"]').text()).toBe('')
})

test('the toggle hides the gallery from the picker', async () => {
  const wrapper = mountWithStores(TemplateGallery)
  const toggle = wrapper.get('[data-testid="gallery-show-in-picker"] input')
  expect((toggle.element as HTMLInputElement).checked).toBe(true)

  await toggle.setValue(false)

  expect(useTemplatesStore().showGallery).toBe(false)
  expect(entryTitles(wrapper)).toHaveLength(templateCatalog.en.length)
})

test('a new gallery request scrolls to it again', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/settings/:tab', name: 'settings', component: { render: () => null } }],
  })
  await router.push('/settings/notes#template-gallery')
  const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => undefined)
  const wrapper = mount(TemplateGallery, {
    global: { plugins: [...testPlugins(), router] },
    attachTo: document.body,
  })
  await flushPromises()
  expect(scroll).toHaveBeenCalledTimes(1)

  useTemplatesStore().requestGallery()
  await flushPromises()

  expect(scroll).toHaveBeenCalledTimes(2)
  expect(scroll.mock.contexts[1]).toBe(wrapper.get('[data-testid="template-gallery"]').element)
  wrapper.unmount()
  scroll.mockRestore()
})

test('an entry whose key is a theme name gets an id of its own', () => {
  const english = templateCatalog.en
  templateCatalog.en = [
    ...english,
    { key: 'work', theme: 'dev', title: 'Work log', description: 'What was done today.', body: '# Work log' },
  ]
  try {
    const wrapper = mountWithStores(TemplateGallery)

    const ids = wrapper.findAll('[id]').map((element) => element.attributes('id'))

    expect(new Set(ids).size).toBe(ids.length)
    expect(entryButton(wrapper, 'Work log', 'Preview').attributes('aria-describedby')).toBe(
      entry(wrapper, 'Work log').get('span').attributes('id')
    )
  } finally {
    templateCatalog.en = english
  }
})

test('adding the same entry again clears the announcement first, so it is read again', async () => {
  const wrapper = mountWithStores(TemplateGallery)
  await entryButton(wrapper, 'Bug report', 'Add to my templates').trigger('click')
  await eventually(() => expect(wrapper.get('[data-testid="gallery-notice"]').text()).not.toBe(''))
  const pending = Promise.withResolvers<never>()
  vi.spyOn(useTemplatesStore(), 'addFromCatalog').mockReturnValueOnce(pending.promise)

  await entryButton(wrapper, 'Bug report', 'Add to my templates').trigger('click')

  expect(wrapper.get('[data-testid="gallery-notice"]').text()).toBe('')
})

test('tells the shortcut of the picker in effect, or none when disabled', async () => {
  const shortcuts = useShortcutsStore()
  const wrapper = mountWithStores(TemplateGallery)
  expect(wrapper.text()).toContain('In the template picker (Ctrl+T or Ctrl+Alt+T)')

  shortcuts.disable('template.new')
  await flushPromises()

  expect(wrapper.text()).toContain('In the template picker and the "New note" menu.')
  shortcuts.resetAll()
})
