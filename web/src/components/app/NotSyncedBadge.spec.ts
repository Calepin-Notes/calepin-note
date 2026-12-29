import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import NotSyncedBadge from './NotSyncedBadge.vue'

const mountBadge = (props = {}) => mount(NotSyncedBadge, { props, global: { plugins: [testI18n()] } })

test('says it in words, with an icon', () => {
  const wrapper = mountBadge()

  expect(wrapper.text()).toBe('Not synced')
  expect(wrapper.find('svg[aria-hidden="true"]').exists()).toBe(true)
})

test('the icon alone keeps the words for screen readers and on hover', () => {
  const wrapper = mountBadge({ iconOnly: true })

  expect(wrapper.get('.sr-only').text()).toBe('Not synced')
  expect(wrapper.attributes('title')).toBe('Not synced')
})
