import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import SharedBadge from './SharedBadge.vue'

test('shows the shared label with an icon', () => {
  const wrapper = mount(SharedBadge, { global: { plugins: [testI18n()] } })

  expect(wrapper.text()).toBe('Shared')
  expect(wrapper.find('svg[aria-hidden="true"]').exists()).toBe(true)
})
