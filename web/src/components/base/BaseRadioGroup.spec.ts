import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseRadioGroup from './BaseRadioGroup.vue'

const options = [
  { value: 'a', label: 'First' },
  { value: 'b', label: 'Second' },
] as const

function mountGroup(props: Record<string, unknown> = {}) {
  return mount(BaseRadioGroup, { props: { legend: 'Pick one', options, modelValue: 'a', ...props } })
}

test('names the group with its legend and shows each option', () => {
  const wrapper = mountGroup()

  expect(wrapper.get('legend').text()).toBe('Pick one')
  expect(wrapper.findAll('label').map((label) => label.text())).toEqual(['First', 'Second'])
})

test('checks the option of the current value, all sharing one name', () => {
  const radios = mountGroup().findAll<HTMLInputElement>('input[type="radio"]')

  expect(radios.map((radio) => radio.element.checked)).toEqual([true, false])
  expect(new Set(radios.map((radio) => radio.attributes('name'))).size).toBe(1)
})

test('emits the chosen value', async () => {
  const wrapper = mountGroup()

  await wrapper.findAll('input')[1]?.setValue(true)

  expect(wrapper.emitted('update:modelValue')).toEqual([['b']])
})

test('can hide its legend visually', () => {
  expect(mountGroup({ hideLegend: true }).get('legend').classes()).toContain('sr-only')
})

test('disables every option', () => {
  expect(mountGroup({ disabled: true }).get('fieldset').attributes()).toHaveProperty('disabled')
})

test('draws the icon slot before each label', () => {
  const wrapper = mount(BaseRadioGroup, {
    props: { legend: 'Pick one', options, modelValue: 'a' },
    slots: { icon: '<template #icon="{ option }"><i>{{ option.value }}</i></template>' },
  })

  expect(wrapper.findAll('label i').map((icon) => icon.text())).toEqual(['a', 'b'])
})

test('renders nothing to choose from an empty list', () => {
  expect(mountGroup({ options: [] }).findAll('input')).toHaveLength(0)
})
