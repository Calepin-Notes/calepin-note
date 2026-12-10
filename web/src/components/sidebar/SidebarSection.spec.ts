import { beforeEach, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import SidebarSection from './SidebarSection.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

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

test('renders without action nor content, and cannot be folded by default', () => {
  const wrapper = mount(SidebarSection, { props: { title: 'Tags' } })

  expect(wrapper.find('button').exists()).toBe(false)
  expect(wrapper.text()).toBe('Tags')
})

test('folds and unfolds its content from its title', async () => {
  const wrapper = mount(SidebarSection, {
    props: { title: 'Tags', collapseId: 'tags' },
    slots: { default: '<ul><li>idea</li></ul>' },
    attachTo: document.body,
  })
  const toggle = wrapper.get('h2 button')
  const content = wrapper.get(`[id="${toggle.attributes('aria-controls')}"]`)
  expect(toggle.attributes('aria-expanded')).toBe('true')
  expect(content.isVisible()).toBe(true)

  await toggle.trigger('click')

  expect(toggle.attributes('aria-expanded')).toBe('false')
  expect(content.isVisible()).toBe(false)
  await toggle.trigger('click')
  expect(content.isVisible()).toBe(true)
  wrapper.unmount()
})

test('keeps the action next to a folded title', async () => {
  const wrapper = mount(SidebarSection, {
    props: { title: 'Tags', collapseId: 'tags' },
    slots: { action: '<button data-testid="action">Search</button>' },
    attachTo: document.body,
  })

  await wrapper.get('h2 button').trigger('click')

  expect(wrapper.get('[data-testid="action"]').isVisible()).toBe(true)
  wrapper.unmount()
})

test('starts folded when the device remembers it, each section apart', async () => {
  localStorage.setItem('layout.collapsedSections', JSON.stringify(['tags']))
  setActivePinia(createPinia())

  const tags = mount(SidebarSection, { props: { title: 'Tags', collapseId: 'tags' } })
  const statuses = mount(SidebarSection, { props: { title: 'Status', collapseId: 'statuses' } })
  await nextTick()

  expect(tags.get('h2 button').attributes('aria-expanded')).toBe('false')
  expect(statuses.get('h2 button').attributes('aria-expanded')).toBe('true')
})
