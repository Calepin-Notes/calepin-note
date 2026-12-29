import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseEmptyState from './BaseEmptyState.vue'

test('shows the text alone', () => {
  const wrapper = mount(BaseEmptyState, { props: { text: 'Nothing yet.' } })

  expect(wrapper.text()).toBe('Nothing yet.')
  expect(wrapper.findAll('p')).toHaveLength(1)
})

test('shows what goes there and the actions', () => {
  const wrapper = mount(BaseEmptyState, {
    props: { text: 'Nothing yet.', hint: 'Notes go here.', centered: true },
    slots: { default: '<button>Create</button>' },
  })

  expect(wrapper.text()).toContain('Notes go here.')
  expect(wrapper.get('button').text()).toBe('Create')
  expect(wrapper.classes()).toContain('m-auto')
})
