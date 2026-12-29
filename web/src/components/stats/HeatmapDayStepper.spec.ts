import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import HeatmapDayStepper from './HeatmapDayStepper.vue'

const mountStepper = (props = { previous: true, next: true }) =>
  mount(HeatmapDayStepper, {
    props,
    slots: { default: 'December 10, 2026' },
    global: { plugins: [testI18n()] },
  })

test('announces the day between two named buttons that step by a day', async () => {
  const wrapper = mountStepper()

  expect(wrapper.get('[role="status"]').text()).toBe('December 10, 2026')
  await wrapper.get('button[aria-label="Previous day"]').trigger('click')
  await wrapper.get('button[aria-label="Next day"]').trigger('click')

  expect(wrapper.emitted('step')).toEqual([[-1], [1]])
})

test('stops at the ends of the grid', () => {
  const wrapper = mountStepper({ previous: false, next: false })

  expect(wrapper.findAll('button').every((button) => button.attributes('disabled') !== undefined)).toBe(true)
})
