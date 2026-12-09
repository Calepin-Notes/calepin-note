import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseFuzzyText from './BaseFuzzyText.vue'

test('marks the characters matched by the query', () => {
  const wrapper = mount(BaseFuzzyText, { props: { text: 'New note', query: 'nn' } })
  expect(wrapper.findAll('mark').map((mark) => mark.text())).toEqual(['N', 'n'])
  expect(wrapper.text()).toBe('New note')
})

test('shows the text unmarked without a query', () => {
  const wrapper = mount(BaseFuzzyText, { props: { text: 'Inbox' } })
  expect(wrapper.find('mark').exists()).toBe(false)
  expect(wrapper.text()).toBe('Inbox')
})
