import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseChoiceTile from './BaseChoiceTile.vue'

const props = { modelValue: 'a', name: 'group', value: 'b', label: 'Second' }

test('a native radio of its group, named by its label', () => {
  const radio = mount(BaseChoiceTile, { props }).get<HTMLInputElement>('input[type="radio"]')

  expect(radio.attributes('name')).toBe('group')
  expect(radio.attributes('aria-label')).toBe('Second')
  expect(radio.element.checked).toBe(false)
})

test('chooses its value, and tells its content', async () => {
  const wrapper = mount(BaseChoiceTile, {
    props,
    slots: { default: `<template #default="{ chosen }">{{ chosen ? 'chosen' : 'free' }}</template>` },
  })
  expect(wrapper.text()).toBe('free')

  await wrapper.get('input').setValue(true)
  expect(wrapper.emitted('update:modelValue')).toEqual([['b']])

  await wrapper.setProps({ modelValue: 'b' })
  expect(wrapper.text()).toBe('chosen')
})

test('an icon tile is the size of a control', () => {
  const wrapper = mount(BaseChoiceTile, { props: { ...props, size: 'icon' } })

  expect(wrapper.classes()).toEqual(expect.arrayContaining(['size-7', 'pointer-coarse:size-11']))
})
