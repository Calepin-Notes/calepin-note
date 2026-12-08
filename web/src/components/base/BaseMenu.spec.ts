import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseMenu from './BaseMenu.vue'

const items = [
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete', danger: true },
]

test('opens, emits the chosen item and closes', async () => {
  const wrapper = mount(BaseMenu, { props: { label: 'Actions', items }, attachTo: document.body })
  expect(wrapper.find('[role="menu"]').exists()).toBe(false)

  await wrapper.get('button[aria-haspopup]').trigger('click')
  expect(wrapper.get('button[aria-haspopup]').attributes('aria-expanded')).toBe('true')
  await wrapper.findAll('[role="menuitem"]')[1]?.trigger('click')

  expect(wrapper.emitted('select')).toEqual([['delete']])
  expect(wrapper.find('[role="menu"]').exists()).toBe(false)
  wrapper.unmount()
})

test('closes on Escape', async () => {
  const wrapper = mount(BaseMenu, { props: { label: 'Actions', items } })
  await wrapper.get('button').trigger('click')

  await wrapper.trigger('keydown', { key: 'Escape' })

  expect(wrapper.find('[role="menu"]').exists()).toBe(false)
})
