import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import SidebarSection from './SidebarSection.vue'

test('shows its title and content', () => {
  const wrapper = mount(SidebarSection, {
    props: { title: 'Notebooks' },
    slots: { default: '<ul><li>Inbox</li></ul>' },
  })

  expect(wrapper.get('h2').text()).toBe('Notebooks')
  expect(wrapper.get('li').text()).toBe('Inbox')
})

test('renders the action slot next to the title', () => {
  const wrapper = mount(SidebarSection, {
    props: { title: 'Notebooks' },
    slots: { action: '<button>Add</button>' },
  })

  expect(wrapper.get('h2').element.nextElementSibling?.textContent).toBe('Add')
})

test('renders without action nor content', () => {
  const wrapper = mount(SidebarSection, { props: { title: 'Tags' } })

  expect(wrapper.find('button').exists()).toBe(false)
  expect(wrapper.text()).toBe('Tags')
})
