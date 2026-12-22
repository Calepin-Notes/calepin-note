import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { useEditorStore } from '@/stores/editor'
import { testI18n } from '@/test/i18n'
import EditorOptionsFields from './EditorOptionsFields.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

test('shows the current options and changes them', async () => {
  useEditorStore().setPreference('readingWidth', 'full')
  const wrapper = mount(EditorOptionsFields, { global: { plugins: [testI18n()] } })
  expect(wrapper.get('select').element.value).toBe('full')

  await wrapper.get('input[type="checkbox"]').setValue(true)

  expect(useEditorStore().preferences.lineNumbers).toBe(true)
})
