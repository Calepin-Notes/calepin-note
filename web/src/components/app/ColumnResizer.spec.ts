import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import ColumnResizer from './ColumnResizer.vue'

const props = { label: 'Resize sidebar', width: 256, min: 192, max: 400 }

test('is an accessible separator', () => {
  const separator = mount(ColumnResizer, { props }).get('[role="separator"]')
  expect(separator.attributes('aria-label')).toBe('Resize sidebar')
  expect(separator.attributes('aria-valuenow')).toBe('256')
})

test('resizes with the arrow keys', async () => {
  const wrapper = mount(ColumnResizer, { props })

  await wrapper.trigger('keydown', { key: 'ArrowRight' })
  await wrapper.trigger('keydown', { key: 'ArrowLeft' })

  expect(wrapper.emitted('resize')).toEqual([[272], [240]])
})
