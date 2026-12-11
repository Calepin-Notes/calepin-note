import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { buttonByText } from '@/test/components'
import { testI18n } from '@/test/i18n'
import DesignGuidanceSection from './DesignGuidanceSection.vue'

test('lists the progress bar, which follows its step', async () => {
  const wrapper = mount(DesignGuidanceSection, { global: { plugins: [testI18n()] } })
  expect(wrapper.get('[role="progressbar"]').attributes('aria-valuetext')).toBe('Step 2 of 5')

  await buttonByText(wrapper, 'Next').trigger('click')

  expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('3')
})

test('lists the anchored popover, opened on its anchor or centered, then closed', async () => {
  const wrapper = mount(DesignGuidanceSection, { global: { plugins: [testI18n()] }, attachTo: document.body })
  expect(wrapper.find('dialog h2').exists()).toBe(false)

  await buttonByText(wrapper, 'Show on the anchor').trigger('click')
  expect(wrapper.get('dialog h2').text()).toBe('Anchored popover')
  await buttonByText(wrapper, 'Close').trigger('click')

  expect(wrapper.find('dialog h2').exists()).toBe(false)
  wrapper.unmount()
})
