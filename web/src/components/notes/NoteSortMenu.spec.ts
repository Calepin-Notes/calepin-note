import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import type { SortMode } from '@/helpers/note_filters'
import NoteSortMenu from './NoteSortMenu.vue'

function mountMenu(modelValue: SortMode = 'updated') {
  return mount(NoteSortMenu, {
    props: { modelValue },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
}

test('shows the current order on its button, named after the setting', () => {
  const wrapper = mountMenu('created')

  const button = wrapper.get('button[aria-haspopup]')

  expect(button.text()).toBe('Sort by Date created')
  expect(button.attributes('aria-label')).toBeUndefined()
  wrapper.unmount()
})

test('offers the three orders and checks the current one', async () => {
  const wrapper = mountMenu('title')

  await wrapper.get('button[aria-haspopup]').trigger('click')
  const items = wrapper.findAll('[role="menuitemradio"]')

  expect(items.map((item) => item.text())).toEqual(['Date modified', 'Date created', 'Title'])
  expect(items.map((item) => item.attributes('aria-checked'))).toEqual(['false', 'false', 'true'])
  wrapper.unmount()
})

test('emits the chosen order', async () => {
  const wrapper = mountMenu()

  await wrapper.get('button[aria-haspopup]').trigger('click')
  await wrapper.findAll('[role="menuitemradio"]')[2]?.trigger('click')

  expect(wrapper.emitted('update:modelValue')).toEqual([['title']])
  wrapper.unmount()
})

test('as an icon, names its button after the setting and the current order', () => {
  const wrapper = mount(NoteSortMenu, {
    props: { modelValue: 'title', iconOnly: true },
    global: { plugins: [testI18n()] },
  })

  expect(wrapper.get('button').attributes('aria-label')).toBe('Sort by: Title')
  expect(wrapper.get('button').text()).toBe('')
})
