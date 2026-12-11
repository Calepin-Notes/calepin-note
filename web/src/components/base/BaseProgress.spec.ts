import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseProgress from './BaseProgress.vue'

function bar(props: { value: number; max: number; label: string }) {
  return mount(BaseProgress, { props }).get('[role="progressbar"]')
}

test('exposes its value, its maximum and its label', () => {
  const progress = bar({ value: 2, max: 5, label: 'Step 2 of 5' })

  expect(progress.attributes('aria-valuenow')).toBe('2')
  expect(progress.attributes('aria-valuemax')).toBe('5')
  expect(progress.attributes('aria-valuetext')).toBe('Step 2 of 5')
  expect(progress.get('div').attributes('style')).toContain('--progress: 40%')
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
