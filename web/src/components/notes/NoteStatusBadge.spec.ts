import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import type { NoteStatus } from '@calepin/shared'
import { testI18n } from '@/test/i18n'
import NoteStatusBadge from './NoteStatusBadge.vue'

function mountBadge(status: NoteStatus) {
  return mount(NoteStatusBadge, { props: { status }, global: { plugins: [testI18n()] } })
}

test('renders nothing for a note without status', () => {
  const wrapper = mountBadge('none')

  expect(wrapper.find('span').exists()).toBe(false)
})

test.each([
  ['active', 'Active'],
  ['on_hold', 'On hold'],
  ['completed', 'Completed'],
  ['dropped', 'Dropped'],
] as const)('shows the %s label', (status, label) => {
  const wrapper = mountBadge(status)

  expect(wrapper.text()).toBe(label)
})
