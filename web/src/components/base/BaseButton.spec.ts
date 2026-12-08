import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseButton from './BaseButton.vue'

test('renders a primary button by default', () => {
  const wrapper = mount(BaseButton, { slots: { default: 'Save' } })
  expect(wrapper.text()).toBe('Save')
  expect(wrapper.attributes('type')).toBe('button')
  expect(wrapper.classes()).toContain('bg-coral-deep')
})

test('renders the secondary variant', () => {
  const wrapper = mount(BaseButton, { props: { variant: 'secondary' } })
  expect(wrapper.classes()).toContain('border-outline')
})

test('is disabled and busy while loading', () => {
  const wrapper = mount(BaseButton, { props: { loading: true, type: 'submit' } })
  expect(wrapper.attributes('disabled')).toBeDefined()
  expect(wrapper.attributes('aria-busy')).toBe('true')
  expect(wrapper.attributes('type')).toBe('submit')
})

test('emits clicks', async () => {
  const wrapper = mount(BaseButton)
  await wrapper.trigger('click')
  expect(wrapper.emitted('click')).toHaveLength(1)
})
