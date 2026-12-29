import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { brand } from '@calepin/shared/brand'
import { useEditorStore } from '@/stores/editor'
import { testI18n } from '@/test/i18n'
import EditorOptionsFields from './EditorOptionsFields.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

const mountOptions = () => mount(EditorOptionsFields, { global: { plugins: [testI18n()] } })

test('shows the current options and changes them', async () => {
  useEditorStore().setPreference('readingWidth', 'full')
  const wrapper = mountOptions()
  expect(wrapper.get('select').element.value).toBe('full')

  await wrapper.get('input[type="checkbox"]').setValue(true)

  expect(useEditorStore().preferences.lineNumbers).toBe(true)
})

test('offers the title lookup of pasted links, on by default, with what it sends', async () => {
  const wrapper = mountOptions()

  const toggle = wrapper.findAll('input[type="checkbox"]')[1]
  const hint = wrapper.get(`#${toggle?.attributes('aria-describedby')}`)

  expect((toggle?.element as HTMLInputElement).checked).toBe(true)
  expect(wrapper.text()).toContain('Title of pasted links')
  expect(hint.text()).toBe(
    `A pasted web address is sent to the ${brand.name} server, which reads the title of the page. An address with a query (?…) is never sent.`
  )
})

test('turns the title lookup off and on again', async () => {
  const wrapper = mountOptions()
  const toggle = wrapper.findAll('input[type="checkbox"]')[1]

  await toggle?.setValue(false)
  expect(useEditorStore().preferences.fetchUrlTitles).toBe(false)

  await toggle?.setValue(true)
  expect(useEditorStore().preferences.fetchUrlTitles).toBe(true)
})

test('changes line numbers, reading width and wrapping', async () => {
  const wrapper = mountOptions()

  await wrapper.findAll('input[type="checkbox"]')[0]?.setValue(true)
  const [width, wrap] = wrapper.findAll('select')
  await width?.setValue('full')
  await wrap?.setValue('all')

  expect(useEditorStore().preferences).toMatchObject({ lineNumbers: true, readingWidth: 'full', wrap: 'all' })
})

test('offers the GitHub snippets, on by default, with what the device contacts', async () => {
  const wrapper = mountOptions()

  const toggle = wrapper.findAll('input[type="checkbox"]')[2]
  const hint = wrapper.get(`#${toggle?.attributes('aria-describedby')}`)

  expect((toggle?.element as HTMLInputElement).checked).toBe(true)
  expect(wrapper.text()).toContain('GitHub snippets')
  expect(hint.text()).toBe(
    'When a note is opened, this device contacts GitHub to load the lines its links quote.'
  )
})

test('turns the GitHub snippets off and on again, kept on the device', async () => {
  const wrapper = mountOptions()
  const toggle = wrapper.findAll('input[type="checkbox"]')[2]

  await toggle?.setValue(false)
  expect(useEditorStore().preferences.githubSnippets).toBe(false)
  expect(localStorage.length).toBeGreaterThan(0)
  setActivePinia(createPinia())
  expect(useEditorStore().preferences.githubSnippets).toBe(false)

  await toggle?.setValue(true)
  expect(useEditorStore().preferences.githubSnippets).toBe(true)
})
