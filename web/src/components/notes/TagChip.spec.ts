import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { tagFixture } from '@/test/components'
import TagChip from './TagChip.vue'

test('shows the tag name with a hash and its pastel', () => {
  const wrapper = mount(TagChip, { props: { tag: tagFixture({ name: 'ideas', color: 'lavender' }) } })

  expect(wrapper.text()).toBe('#ideas')
  expect(wrapper.get('span').classes()).toContain('bg-lavender')
})

test('renders slotted content after the name', () => {
  const wrapper = mount(TagChip, {
    props: { tag: tagFixture() },
    slots: { default: '<button>x</button>' },
  })

  expect(wrapper.find('button').exists()).toBe(true)
})
