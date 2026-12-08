import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import SettingsSection from './SettingsSection.vue'

test('renders a section labelled by its heading, with its description and content', () => {
  const wrapper = mount(SettingsSection, {
    props: { title: 'Storage', description: 'Where notes live' },
    slots: { default: '<p>Body</p>' },
  })

  const section = wrapper.get('section')
  expect(section.attributes('aria-labelledby')).toBe(wrapper.get('h2').attributes('id'))
  expect(wrapper.get('h2').text()).toBe('Storage')
  expect(wrapper.text()).toContain('Where notes live')
  expect(wrapper.text()).toContain('Body')
})

test('omits the description when there is none', () => {
  const wrapper = mount(SettingsSection, { props: { title: 'Storage' } })

  expect(wrapper.findAll('p')).toHaveLength(0)
})
