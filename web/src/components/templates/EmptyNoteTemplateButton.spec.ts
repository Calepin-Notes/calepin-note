import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mountWithStores } from '@/test/components'
import { useTemplatesStore } from '@/stores/templates'
import EmptyNoteTemplateButton from './EmptyNoteTemplateButton.vue'

beforeEach(() => setActivePinia(createPinia()))

test('opens the template picker for its note', async () => {
  const wrapper = mountWithStores(EmptyNoteTemplateButton, { noteId: 'note-1' })

  await wrapper.get('button').trigger('click')

  expect(wrapper.get('button').text()).toBe('Use a template')
  expect(useTemplatesStore().pickerOpen).toBe(true)
  expect(useTemplatesStore().pickerNoteId).toBe('note-1')
})
