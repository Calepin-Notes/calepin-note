import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Template } from '@calepin/shared'
import { cleanUpLibraryTest, dialogButton, mountWithStores, startLibraryWithInbox } from '@/test/components'
import NoteEditor from '@/components/editor/NoteEditor.vue'
import TemplateEditorDialog from './TemplateEditorDialog.vue'

beforeEach(startLibraryWithInbox)
afterEach(cleanUpLibraryTest)

const daily = { id: 'template-1', title: 'Daily', body: '# Day' } as Template

function mountDialog(template: Template | null, submit = vi.fn().mockResolvedValue(undefined)) {
  const onUpdateOpen = vi.fn()
  const wrapper = mountWithStores(TemplateEditorDialog, {
    template,
    open: true,
    submit,
    'onUpdate:open': onUpdateOpen,
  })
  return { wrapper, onSave: submit, onUpdateOpen }
}

test('opens a new template with an empty name and a disabled Save', () => {
  const { wrapper } = mountDialog(null)

  expect(wrapper.text()).toContain('New template')
  expect(wrapper.get<HTMLInputElement>('dialog input').element.value).toBe('')
  expect(dialogButton(wrapper, 'Save').attributes('disabled')).toBeDefined()
})

test('fills the name and the content of the edited template', () => {
  const { wrapper } = mountDialog(daily)

  expect(wrapper.get<HTMLInputElement>('dialog input').element.value).toBe('Daily')
  expect(wrapper.findComponent(NoteEditor).props('body')).toBe('# Day')
})

test('saves the edited name and content on Save, then closes', async () => {
  const { wrapper, onSave, onUpdateOpen } = mountDialog(daily)

  await wrapper.get('dialog input').setValue('Journal')
  wrapper.findComponent(NoteEditor).vm.$emit('change', '# Today')
  await dialogButton(wrapper, 'Save').trigger('click')
  await flushPromises()

  expect(onSave).toHaveBeenCalledWith({ title: 'Journal', body: '# Today' })
  expect(onUpdateOpen).toHaveBeenCalledWith(false)
})

test('never saves a blank name', async () => {
  const { wrapper, onSave } = mountDialog(daily)

  await wrapper.get('dialog input').setValue('   ')
  await dialogButton(wrapper, 'Save').trigger('click')

  expect(onSave).not.toHaveBeenCalled()
})

test('closes on Cancel without saving', async () => {
  const { wrapper, onSave, onUpdateOpen } = mountDialog(daily)

  await dialogButton(wrapper, 'Cancel').trigger('click')

  expect(onSave).not.toHaveBeenCalled()
  expect(onUpdateOpen).toHaveBeenCalledWith(false)
})

test('stays open with the edits and an alert when saving fails', async () => {
  const { wrapper, onUpdateOpen } = mountDialog(daily, vi.fn().mockRejectedValue(new Error('quota')))

  await wrapper.get('dialog input').setValue('Journal')
  await dialogButton(wrapper, 'Save').trigger('click')
  await flushPromises()

  expect(onUpdateOpen).not.toHaveBeenCalled()
  expect(wrapper.get('[role="alert"]').text()).toBe(
    'The template could not be saved. Your changes are kept: try again.'
  )
  expect(wrapper.get<HTMLInputElement>('dialog input').element.value).toBe('Journal')
})

test('does not close before the save has finished', async () => {
  const { wrapper, onUpdateOpen } = mountDialog(daily, vi.fn().mockReturnValue(new Promise(() => {})))

  await dialogButton(wrapper, 'Save').trigger('click')
  await flushPromises()

  expect(onUpdateOpen).not.toHaveBeenCalled()
  expect(dialogButton(wrapper, 'Save').attributes('disabled')).toBeDefined()
})
