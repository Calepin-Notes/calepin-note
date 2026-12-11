import { afterEach, beforeEach, expect, test } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { testPlugins } from '@/test/components'
import { startTestLibrary } from '@/test/library'
import { onboardingRouter } from '@/test/onboarding'
import { useLibraryStore } from '@/stores/library'
import { useOnboardingStore } from '@/stores/onboarding'
import StepPlan from './StepPlan.vue'

let wrapper: VueWrapper

beforeEach(async () => {
  await startTestLibrary()
  wrapper = mount(StepPlan, { global: { plugins: [...testPlugins(), await onboardingRouter()] } })
})
afterEach(async () => {
  wrapper.unmount()
  await useLibraryStore().stop()
})

test('explains the three moments of the workflow', () => {
  expect(wrapper.text()).toContain('An example of working together')
  expect(wrapper.findAll('ol li')).toHaveLength(3)
  expect(wrapper.findAll('ol li')[0]?.text()).toContain('implementation plan')
})

test('links to the guide of the Help page, in a new tab', () => {
  const link = wrapper.get('[data-testid="guide-link"]')

  expect(link.text()).toBe('Read the guide')
  expect(link.attributes('href')).toBe('/help#guide')
  expect(link.attributes('target')).toBe('_blank')
  expect(link.attributes('rel')).toBe('noopener')
})

test('adds the example note and the "Implementation plan" template unless unticked', async () => {
  const checkbox = wrapper.get('input[type="checkbox"]')
  expect(wrapper.get('label').text()).toBe(
    'Add the example note and the “Implementation plan” template to my notes'
  )
  expect((checkbox.element as HTMLInputElement).checked).toBe(true)

  await checkbox.setValue(false)

  expect(useOnboardingStore().includesAgentExample).toBe(false)
})
