import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { tagFixture } from '@/test/components'
import { testI18n } from '@/test/i18n'
import NoteBadges from './NoteBadges.vue'

const mountBadges = (props: InstanceType<typeof NoteBadges>['$props']) =>
  mount(NoteBadges, { props, global: { plugins: [testI18n()] } })

test('shows the status and the tags', () => {
  const wrapper = mountBadges({
    status: 'active',
    tags: [tagFixture({ name: 'idea' })],
    conflict: false,
    shared: false,
  })

  expect(wrapper.text()).toContain('Active')
  expect(wrapper.text()).toContain('idea')
})

test('shows nothing for a plain note', () => {
  expect(mountBadges({ status: 'none', tags: [], conflict: false, shared: false }).text()).toBe('')
})
