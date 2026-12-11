import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import ImportReportDetails from './ImportReportDetails.vue'

test('shows its summary, folded, with the details in the slot', () => {
  const wrapper = mount(ImportReportDetails, {
    props: { summary: '2 files skipped', testId: 'skipped' },
    slots: { default: '<p>budget.pdf</p>' },
  })

  expect(wrapper.get('summary').text()).toBe('2 files skipped')
  expect(wrapper.get('summary').attributes('data-testid')).toBe('skipped')
  expect(wrapper.get('details').attributes('open')).toBeUndefined()
  expect(wrapper.get('details p').text()).toBe('budget.pdf')
})

test('needs no test id', () => {
  const wrapper = mount(ImportReportDetails, { props: { summary: 'Technical details' } })

  expect(wrapper.get('summary').attributes('data-testid')).toBeUndefined()
})
