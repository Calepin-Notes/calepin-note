import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { notebookIconNames } from '@/helpers/notebook_icons'
import { testI18n } from '@/test/i18n'
import NotebookIconPicker from './NotebookIconPicker.vue'

function mountPicker(modelValue: string) {
  return mount(NotebookIconPicker, { props: { modelValue }, global: { plugins: [testI18n()] } })
}

test('offers one labelled radio per icon', () => {
  const wrapper = mountPicker('book')

  const radios = wrapper.findAll('input[type="radio"]')
  expect(radios).toHaveLength(notebookIconNames.length)
  expect(radios.map((radio) => radio.attributes('value'))).toEqual(notebookIconNames)
  expect(wrapper.get('input[value="lightbulb"]').attributes('aria-label')).toBe('Light bulb')
})

test('checks the current icon', () => {
  const wrapper = mountPicker('star')

  expect(wrapper.get<HTMLInputElement>('input[value="star"]').element.checked).toBe(true)
  expect(wrapper.get<HTMLInputElement>('input[value="book"]').element.checked).toBe(false)
})

test('emits the chosen icon', async () => {
  const wrapper = mountPicker('book')

  await wrapper.get('input[value="coffee"]').setValue(true)

  expect(wrapper.emitted('update:modelValue')).toEqual([['coffee']])
})

test('checks nothing for an unknown icon', () => {
  const wrapper = mountPicker('unknown')

  expect(wrapper.findAll<HTMLInputElement>('input').filter((radio) => radio.element.checked)).toHaveLength(0)
})
