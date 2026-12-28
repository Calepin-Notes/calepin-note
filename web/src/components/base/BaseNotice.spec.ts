import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseNotice from './BaseNotice.vue'
import BaseNoticeButton from './BaseNoticeButton.vue'

test('is an empty live region without text', () => {
  const wrapper = mount(BaseNotice, { props: { text: '' }, slots: { action: 'Undo' } })

  expect(wrapper.get('[role="status"]').text()).toBe('')
  expect(wrapper.classes()).toContain('sr-only')
})

test('shows its text and its action, at the given level', () => {
  const wrapper = mount(BaseNotice, {
    props: { text: 'Done', level: 'high' },
    slots: { action: '<button>Undo</button>' },
  })

  expect(wrapper.text()).toContain('Done')
  expect(wrapper.get('button').text()).toBe('Undo')
  expect(wrapper.classes()).toEqual(expect.arrayContaining(['bg-cocoa', 'bottom-24']))
})

test('its button takes the pointer, which the notice lets through', async () => {
  const button = mount(BaseNoticeButton, { slots: { default: 'Undo' } })

  await button.trigger('click')

  expect(button.classes()).toContain('pointer-events-auto')
  expect(button.emitted('click')).toHaveLength(1)
})
