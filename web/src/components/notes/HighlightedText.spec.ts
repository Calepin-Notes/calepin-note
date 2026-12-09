import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import HighlightedText from './HighlightedText.vue'

test('marks the parts matching the terms', () => {
  const wrapper = mount(HighlightedText, {
    props: { text: 'Weekly Réunion', terms: [{ text: 'reunion', mode: 'word' }] },
  })

  expect(wrapper.text()).toBe('Weekly Réunion')
  expect(wrapper.findAll('mark').map((mark) => mark.text())).toEqual(['Réunion'])
})

test('marks only whole words for a complete word', () => {
  const wrapper = mount(HighlightedText, {
    props: { text: 'concat cat', terms: [{ text: 'cat', mode: 'word' }] },
  })

  expect(wrapper.findAll('mark').map((mark) => mark.text())).toEqual(['cat'])
})

test('renders plain text without terms', () => {
  const wrapper = mount(HighlightedText, { props: { text: 'Plain' } })

  expect(wrapper.text()).toBe('Plain')
  expect(wrapper.find('mark').exists()).toBe(false)
})
