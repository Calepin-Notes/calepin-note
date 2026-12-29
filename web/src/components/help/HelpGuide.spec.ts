import { afterEach, expect, test, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { buttonByText, testPlugins } from '@/test/components'
import { eventually } from '@/test/library'
import * as guides from '@/onboarding/guides'
import HelpGuide from './HelpGuide.vue'

let wrapper: VueWrapper

function mountGuide(guide: guides.GuideId) {
  wrapper = mount(HelpGuide, { props: { guide }, global: { plugins: testPlugins() } })
  return wrapper
}

afterEach(() => {
  wrapper.unmount()
  vi.restoreAllMocks()
})

test('shows the title, the description and the text of its guide, then says it is shown', async () => {
  mountGuide('context')
  expect(wrapper.text()).toContain('Loading…')
  expect(wrapper.emitted('shown')).toBeUndefined()

  await eventually(() => expect(wrapper.find('[data-testid="help-guide"]').exists()).toBe(true))

  expect(wrapper.get('h2').text()).toBe('One place for the context of your projects')
  expect(wrapper.text()).toContain('A notebook per project, shared by all your agents.')
  await eventually(() => expect(wrapper.emitted('shown')).toHaveLength(1))
})

test('a guide that cannot be loaded shows an error, and its text after a retry', async () => {
  const load = vi.spyOn(guides, 'loadGuide').mockRejectedValueOnce(new Error('offline'))
  mountGuide('plan')
  await eventually(() => expect(wrapper.find('[role="alert"]').exists()).toBe(true))
  expect(wrapper.get('h2').text()).toBe('Guide')
  expect(wrapper.emitted('shown')).toBeUndefined()

  load.mockResolvedValue('# Title\n\nText of the guide')
  await buttonByText(wrapper, 'Try again').trigger('click')

  await eventually(() => expect(wrapper.get('[data-testid="help-guide"]').text()).toBe('Text of the guide'))
  expect(wrapper.get('h2').text()).toBe('Title')
})

test('its blocks of code are reached with the keyboard, to scroll the long lines', async () => {
  vi.spyOn(guides, 'loadGuide').mockResolvedValue('# Title\n\n```\na long line\n```')
  mountGuide('plan')

  await eventually(() => expect(wrapper.get('pre').attributes('tabindex')).toBe('0'))
})
