import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import ConflictBadge from './ConflictBadge.vue'

test('shows the conflict label with an icon', () => {
  const wrapper = mount(ConflictBadge, { global: { plugins: [testI18n()] } })

  expect(wrapper.text()).toBe('Conflict')
  expect(wrapper.find('svg[aria-hidden="true"]').exists()).toBe(true)
})
