import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import BaseSearchSelect from './BaseSearchSelect.vue'

const options = [
  { value: 'inbox', label: 'Inbox' },
  { value: 'work', label: 'Work' },
  { value: 'projects', label: 'Work / Projects' },
]

function mountSelect(modelValue = 'inbox', extra: Record<string, unknown> = {}) {
  return mount(BaseSearchSelect, {
    props: { label: 'Notebook', options, modelValue, ...extra },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
}

test('shows the chosen option on the button, labelled', () => {
  const wrapper = mountSelect('work')
  const button = wrapper.get('button')
  expect(button.text()).toBe('Work')
  expect(button.attributes('aria-labelledby')).toContain(button.attributes('id'))
  wrapper.unmount()
})

test('filters the options by fuzzy search and picks one with the keyboard', async () => {
  const wrapper = mountSelect()
  await wrapper.get('button').trigger('click')
  const input = wrapper.get('input[role="combobox"]')

  await input.setValue('wpj')
  expect(wrapper.findAll('[role="option"]').map((option) => option.text())).toEqual(['Work / Projects'])
  await input.trigger('keydown', { key: 'Enter' })

  expect(wrapper.emitted('update:modelValue')).toEqual([['projects']])
  expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
  wrapper.unmount()
})

test('moves the highlight with the arrows', async () => {
  const wrapper = mountSelect()
  await wrapper.get('button').trigger('click')
  const input = wrapper.get('input[role="combobox"]')

  await input.trigger('keydown', { key: 'ArrowDown' })

  expect(wrapper.findAll('[role="option"]')[1]?.attributes('aria-selected')).toBe('true')
  expect(input.attributes('aria-activedescendant')).toBe(
    wrapper.findAll('[role="option"]')[1]?.attributes('id')
  )
  wrapper.unmount()
})

test('says when nothing matches', async () => {
  const wrapper = mountSelect()
  await wrapper.get('button').trigger('click')
  await wrapper.get('input').setValue('zzz')
  expect(wrapper.text()).toContain('No match')
  wrapper.unmount()
})

test('closes on Escape without choosing', async () => {
  const wrapper = mountSelect()
  await wrapper.get('button').trigger('click')
  await wrapper.get('input').trigger('keydown', { key: 'Escape' })
  expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  wrapper.unmount()
})

test('does not open when disabled and shows the placeholder without a value', async () => {
  const wrapper = mountSelect('', { disabled: true, placeholder: '—' })
  expect(wrapper.get('button').text()).toBe('—')
  await wrapper.get('button').trigger('click')
  expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
  wrapper.unmount()
})

test('leaves Enter to the input method while composing', async () => {
  const wrapper = mountSelect()
  await wrapper.get('button').trigger('click')
  const input = wrapper.get('input[role="combobox"]')

  await input.trigger('keydown', { key: 'Enter', isComposing: true })
  await input.trigger('keydown', { key: 'Enter', keyCode: 229 })

  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  expect(wrapper.find('[role="listbox"]').exists()).toBe(true)
  wrapper.unmount()
})
