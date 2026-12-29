import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseProgress from './BaseProgress.vue'

function bar(props: { value: number; max: number; label: string }) {
  return mount(BaseProgress, { props }).get('[data-testid="progress-bar"]')
}

test('fills the bar in proportion', () => {
  const progress = bar({ value: 2, max: 5, label: 'Step 2 of 5' })

  expect(progress.get('div').attributes('style')).toContain('--progress: 40%')
})

// Regression (issue #142): the bar was named and valued by the label, read three times in all.
test('says its label once: the bar repeats it for the eyes only', () => {
  const wrapper = mount(BaseProgress, { props: { value: 2, max: 5, label: 'Step 2 of 5' } })

  expect(wrapper.html().split('Step 2 of 5')).toHaveLength(2)
  expect(wrapper.get('[data-testid="progress-bar"]').attributes('aria-hidden')).toBe('true')
})

test('shows the label and announces it', () => {
  const wrapper = mount(BaseProgress, { props: { value: 1, max: 5, label: 'Step 1 of 5' } })

  expect(wrapper.get('[role="status"]').text()).toBe('Step 1 of 5')
})

test('keeps the bar between empty and full', () => {
  expect(bar({ value: 9, max: 5, label: 'x' }).get('div').attributes('style')).toContain('--progress: 100%')
  expect(bar({ value: -1, max: 5, label: 'x' }).get('div').attributes('style')).toContain('--progress: 0%')
  expect(bar({ value: 1, max: 0, label: 'x' }).get('div').attributes('style')).toContain('--progress: 0%')
})
