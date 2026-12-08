import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import SidebarItem from './SidebarItem.vue'

test('shows label and count, marks the active entry', () => {
  const wrapper = mount(SidebarItem, { props: { label: 'All notes', count: 3, active: true } })
  expect(wrapper.text()).toContain('All notes')
  expect(wrapper.text()).toContain('3')
  expect(wrapper.get('button').attributes('aria-current')).toBe('page')
})

test('emits select on click', async () => {
  const wrapper = mount(SidebarItem, { props: { label: 'Trash' } })
  await wrapper.get('button').trigger('click')
  expect(wrapper.emitted('select')).toHaveLength(1)
  expect(wrapper.get('button').attributes('aria-current')).toBeUndefined()
})
