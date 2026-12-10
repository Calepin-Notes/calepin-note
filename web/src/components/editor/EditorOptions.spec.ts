import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { brand } from '@calepin/shared/brand'
import { useEditorStore } from '@/stores/editor'
import { testI18n } from '@/test/i18n'
import EditorOptions from './EditorOptions.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

async function openOptions() {
  const wrapper = mount(EditorOptions, { global: { plugins: [testI18n()] }, attachTo: document.body })
  await wrapper.get('button[aria-label="Display options"]').trigger('click')
  return wrapper
}

test('offers the title lookup of pasted links, on by default, with what it sends', async () => {
  const wrapper = await openOptions()

  const toggle = wrapper.findAll('input[type="checkbox"]')[1]
  const hint = wrapper.get(`#${toggle?.attributes('aria-describedby')}`)

  expect((toggle?.element as HTMLInputElement).checked).toBe(true)
  expect(wrapper.text()).toContain('Title of pasted links')
  expect(hint.text()).toBe(
    `A pasted web address is sent to the ${brand.name} server, which reads the title of the page.`
  )
  wrapper.unmount()
})

test('turns the title lookup off and on again', async () => {
  const wrapper = await openOptions()
  const toggle = wrapper.findAll('input[type="checkbox"]')[1]

  await toggle?.setValue(false)
  expect(useEditorStore().preferences.fetchUrlTitles).toBe(false)

  await toggle?.setValue(true)
  expect(useEditorStore().preferences.fetchUrlTitles).toBe(true)
  wrapper.unmount()
})

test('changes line numbers, reading width and wrapping', async () => {
  const wrapper = await openOptions()

  await wrapper.findAll('input[type="checkbox"]')[0]?.setValue(true)
  const [width, wrap] = wrapper.findAll('select')
  await width?.setValue('full')
  await wrap?.setValue('all')

  expect(useEditorStore().preferences).toMatchObject({ lineNumbers: true, readingWidth: 'full', wrap: 'all' })
  wrapper.unmount()
})
