import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import SidebarItem from './SidebarItem.vue'

function mountItem(props: {
  label: string
  count?: number | null
  active?: boolean
  treeIdPrefix?: string | null
  rovingId?: string | null
  tabbable?: boolean
}) {
  return mount(SidebarItem, { props, global: { plugins: [testI18n()] } })
}

test('shows label and count, marks the active entry', () => {
  const wrapper = mountItem({ label: 'All notes', count: 3, active: true })
  expect(wrapper.text()).toContain('All notes')
  expect(wrapper.get('[aria-hidden="true"]').text()).toBe('3')
  expect(wrapper.get('button').attributes('aria-current')).toBe('page')
})

test('gives the count its context for screen readers', () => {
  const wrapper = mountItem({ label: 'Work', count: 3 })

  expect(wrapper.get('.sr-only').text()).toBe('3 notes')
})

test('says "1 note" for a single note', () => {
  const wrapper = mountItem({ label: 'Work', count: 1 })

  expect(wrapper.get('.sr-only').text()).toBe('1 note')
})

test('says "No notes" for an empty entry', () => {
  const wrapper = mountItem({ label: 'Work', count: 0 })

  expect(wrapper.get('.sr-only').text()).toBe('No notes')
})

test('shows no count without one', () => {
  const wrapper = mountItem({ label: 'Trash' })

  expect(wrapper.find('.sr-only').exists()).toBe(false)
  expect(wrapper.find('[data-testid="sidebar-count"]').exists()).toBe(false)
})

test('emits select on click', async () => {
  const wrapper = mountItem({ label: 'Trash' })
  await wrapper.get('button').trigger('click')
  expect(wrapper.emitted('select')).toHaveLength(1)
  expect(wrapper.get('button').attributes('aria-current')).toBeUndefined()
})

test('in a tree, leaves the focus to the tree item and names its label and count', () => {
  const wrapper = mountItem({ label: 'Work', count: 2, active: true, treeIdPrefix: 'row' })

  const button = wrapper.get('button')
  expect(button.attributes('tabindex')).toBe('-1')
  expect(button.attributes('aria-current')).toBeUndefined()
  expect(wrapper.get('#row-label').text()).toBe('Work')
  expect(wrapper.get('#row-count').text()).toBe('2 notes')
})

test('in a list moved through with the arrows, carries its id and leaves the tab stop to another item', () => {
  const props = { label: 'Work', rovingId: 'work' }

  const [item, other] = [mountItem(props), mountItem({ ...props, tabbable: false })]

  expect(item.get('button').attributes('data-roving-id')).toBe('work')
  expect(item.get('button').attributes('tabindex')).toBeUndefined()
  expect(other.get('button').attributes('tabindex')).toBe('-1')
})
