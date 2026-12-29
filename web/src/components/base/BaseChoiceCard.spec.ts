import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseChoiceCard from './BaseChoiceCard.vue'

const props = { modelValue: false, title: 'Journal', description: 'One note a day' }

test('a checkbox named by the title and described by the line under it', () => {
  const wrapper = mount(BaseChoiceCard, { props })
  const box = wrapper.get('input[type="checkbox"]')

  expect(wrapper.get(`#${CSS.escape(box.attributes('aria-labelledby') ?? '')}`).text()).toBe('Journal')
  expect(wrapper.get(`#${CSS.escape(box.attributes('aria-describedby') ?? '')}`).text()).toBe(
    'One note a day'
  )
})

test('checks, with an ink frame', async () => {
  const wrapper = mount(BaseChoiceCard, { props })
  expect(wrapper.classes()).toContain('border-line')

  await wrapper.get('input').setValue(true)
  expect(wrapper.emitted('update:modelValue')).toEqual([[true]])

  await wrapper.setProps({ modelValue: true })
  expect(wrapper.classes()).toContain('border-ink')
})

test('keeps the details out of the label', () => {
  const wrapper = mount(BaseChoiceCard, { props, slots: { details: '<input data-testid="own" />' } })

  expect(wrapper.find('[data-testid="own"]').exists()).toBe(true)
  expect(wrapper.find('label [data-testid="own"]').exists()).toBe(false)
})
