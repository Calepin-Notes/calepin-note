import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import BaseNotice from './BaseNotice.vue'
import BaseNoticeButton from './BaseNoticeButton.vue'

const global = { plugins: [testI18n()] }

test('shows its text and its action', () => {
  const wrapper = mount(BaseNotice, {
    props: { text: 'Done' },
    slots: { action: '<button>Undo</button>' },
    global,
  })

  expect(wrapper.text()).toContain('Done')
  expect(wrapper.get('button').text()).toBe('Undo')
  expect(wrapper.find('svg').exists()).toBe(false)
  expect(wrapper.find('details').exists()).toBe(false)
})

test('an error has an icon and folds its technical detail', () => {
  const wrapper = mount(BaseNotice, {
    props: { text: 'The export failed.', tone: 'error', detail: 'disk full' },
    global,
  })

  expect(wrapper.find('svg').exists()).toBe(true)
  expect(wrapper.get('summary').text()).toBe('Technical details')
  expect(wrapper.get('details').attributes('open')).toBeUndefined()
  expect(wrapper.get('[data-testid="notice-detail"]').text()).toBe('disk full')
})

test('its button takes the pointer, which the notice lets through', async () => {
  const button = mount(BaseNoticeButton, { slots: { default: 'Undo' } })

  await button.trigger('click')

  expect(button.classes()).toContain('pointer-events-auto')
  expect(button.emitted('click')).toHaveLength(1)
})
