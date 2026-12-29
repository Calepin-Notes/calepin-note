import { expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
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

test('opens from outside and focuses the first item', async () => {
  const wrapper = mount(BaseMenu, { props: { label: 'Actions', items }, attachTo: document.body })

  await (wrapper.vm as unknown as { show: () => Promise<void> }).show()

  expect(wrapper.find('[role="menu"]').exists()).toBe(true)
  expect(document.activeElement?.textContent?.trim()).toBe('Edit')
  wrapper.unmount()
})

test('moves between items with the arrows and gives the focus back on Escape', async () => {
  const wrapper = mount(BaseMenu, { props: { label: 'Actions', items }, attachTo: document.body })
  await wrapper.get('button[aria-haspopup]').trigger('click')
  await wrapper.vm.$nextTick()

  await wrapper.get('[role="menu"]').trigger('keydown', { key: 'ArrowDown' })
  expect(document.activeElement?.textContent?.trim()).toBe('Delete')
  await wrapper.get('[role="menu"]').trigger('keydown', { key: 'Escape' })

  expect(wrapper.find('[role="menu"]').exists()).toBe(false)
  expect(document.activeElement).toBe(wrapper.get('button[aria-haspopup]').element)
  wrapper.unmount()
})

test('closes when the focus leaves it', async () => {
  const outside = document.createElement('button')
  document.body.append(outside)
  const wrapper = mount(BaseMenu, { props: { label: 'Actions', items }, attachTo: document.body })
  await wrapper.get('button[aria-haspopup]').trigger('click')

  await wrapper.get('[role="menuitem"]').trigger('focusout', { relatedTarget: outside })

  expect(wrapper.find('[role="menu"]').exists()).toBe(false)
  wrapper.unmount()
  outside.remove()
})

test('keeps a disabled item focusable but inert, and announces it', async () => {
  const wrapper = mount(BaseMenu, {
    props: { label: 'Actions', items: [{ key: 'export', label: 'Export', disabled: true }, ...items] },
    attachTo: document.body,
  })
  await wrapper.get('button[aria-haspopup]').trigger('click')
  const [disabled, enabled] = wrapper.findAll('[role="menuitem"]')

  await disabled?.trigger('click')

  expect(disabled?.attributes('aria-disabled')).toBe('true')
  expect(enabled?.attributes('aria-disabled')).toBeUndefined()
  expect(wrapper.emitted('select')).toBeUndefined()
  expect(wrapper.find('[role="menu"]').exists()).toBe(true)
  wrapper.unmount()
})

test('opens on Down from its button and focuses the first item', async () => {
  const wrapper = mount(BaseMenu, { props: { label: 'Actions', items }, attachTo: document.body })

  await wrapper.get('button[aria-haspopup]').trigger('keydown', { key: 'ArrowDown' })
  await flushPromises()

  expect(wrapper.find('[role="menu"]').exists()).toBe(true)
  expect(document.activeElement?.textContent?.trim()).toBe('Edit')
  wrapper.unmount()
})

test('opens on Up from its button and focuses the last item', async () => {
  const wrapper = mount(BaseMenu, { props: { label: 'Actions', items }, attachTo: document.body })

  await wrapper.get('button[aria-haspopup]').trigger('keydown', { key: 'ArrowUp' })
  await flushPromises()

  expect(document.activeElement?.textContent?.trim()).toBe('Delete')
  wrapper.unmount()
})

test('leaves its button out of the tab order when not tabbable', () => {
  const tabbable = mount(BaseMenu, { props: { label: 'Actions', items } })
  const inTree = mount(BaseMenu, { props: { label: 'Actions', items, tabbable: false } })

  expect(tabbable.get('button[aria-haspopup]').attributes('tabindex')).toBeUndefined()
  expect(inTree.get('button[aria-haspopup]').attributes('tabindex')).toBe('-1')
})

test('names a text trigger from its label and its visible text', () => {
  const wrapper = mount(BaseMenu, {
    props: { label: 'Sort by', items, variant: 'text' },
    slots: { trigger: 'Title' },
  })

  const button = wrapper.get('button[aria-haspopup]')

  expect(button.text()).toBe('Sort byTitle')
  expect(button.attributes('aria-label')).toBeUndefined()
  expect(button.get('.sr-only').text()).toBe('Sort by')
})

test('turns items with a checked state into radio items', async () => {
  const choices = [
    { key: 'a', label: 'A', checked: true },
    { key: 'b', label: 'B', checked: false },
  ]
  const wrapper = mount(BaseMenu, { props: { label: 'Order', items: choices }, attachTo: document.body })

  await wrapper.get('button[aria-haspopup]').trigger('click')
  const radios = wrapper.findAll('[role="menuitemradio"]')

  expect(radios.map((radio) => radio.attributes('aria-checked'))).toEqual(['true', 'false'])
  expect(radios[0]?.find('svg').exists()).toBe(true)
  expect(radios[1]?.find('svg').exists()).toBe(false)
  expect(document.activeElement).toBe(radios[0]?.element)
  wrapper.unmount()
})

test('aligns the menu on the requested side', async () => {
  const wrapper = mount(BaseMenu, {
    props: { label: 'Actions', items, align: 'left' },
    attachTo: document.body,
  })

  await wrapper.get('button[aria-haspopup]').trigger('click')

  expect(wrapper.get('[role="menu"]').classes()).toContain('left-0')
  wrapper.unmount()
})

test('the end of a split button keeps its name and opens the same menu', async () => {
  const wrapper = mount(BaseMenu, { props: { label: 'More', items, variant: 'split' } })
  const trigger = wrapper.get('button')

  await trigger.trigger('click')

  expect(trigger.attributes('aria-label')).toBe('More')
  expect(wrapper.findAll('[role="menuitem"]')).toHaveLength(2)
})

test('shows the header slot above the items, not as an item', async () => {
  const wrapper = mount(BaseMenu, { props: { label: 'Account', items }, slots: { header: 'Signed in' } })

  await wrapper.get('button').trigger('click')

  expect(wrapper.get('[role="menu"]').text()).toMatch(/^Signed in/)
  expect(wrapper.findAll('[role="menuitem"]')).toHaveLength(2)
})

test('names a group of items and separates it from the others', async () => {
  const wrapper = mount(BaseMenu, {
    props: {
      label: 'Actions',
      items: [
        { key: 'en', label: 'English', group: 'Language', checked: true },
        { key: 'fr', label: 'Français', group: 'Language', checked: false },
        ...items,
      ],
    },
  })

  await wrapper.get('button').trigger('click')

  expect(wrapper.findAll('[role="group"]')).toHaveLength(1)
  expect(wrapper.get('[role="group"]').attributes('aria-label')).toBe('Language')
  expect(wrapper.findAll('[role="group"] [role="menuitemradio"]')).toHaveLength(2)
  expect(wrapper.findAll('[role="menuitem"]')).toHaveLength(2)
})
