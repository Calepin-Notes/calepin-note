import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import EditorOptionsFields from '@/components/editor/EditorOptionsFields.vue'
import { useEditorStore } from '@/stores/editor'
import { testI18n } from '@/test/i18n'
import LinksSection from './LinksSection.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

const plugins = () => ({ global: { plugins: [testI18n()] } })

test('offers the two link settings of the device, both on by default', () => {
  const wrapper = mount(LinksSection, plugins())

  const labels = wrapper.findAll('label').map((label) => label.text())
  const boxes = wrapper.findAll<HTMLInputElement>('input[type="checkbox"]')

  expect(wrapper.get('h2').text()).toBe('Links')
  expect(labels).toEqual(['Title of pasted links', 'GitHub snippets'])
  expect(boxes.map((box) => box.element.checked)).toEqual([true, true])
})

test('shares its state with the display options of the editor, both ways', async () => {
  const section = mount(LinksSection, plugins())
  const options = mount(EditorOptionsFields, plugins())
  const [titles, snippets] = section.findAll<HTMLInputElement>('input[type="checkbox"]')
  const [, optionTitles, optionSnippets] = options.findAll<HTMLInputElement>('input[type="checkbox"]')

  await titles?.setValue(false)
  expect(optionTitles?.element.checked).toBe(false)
  expect(useEditorStore().preferences.fetchUrlTitles).toBe(false)

  await optionSnippets?.setValue(false)
  expect(snippets?.element.checked).toBe(false)
})
