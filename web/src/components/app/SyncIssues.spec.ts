import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import SyncIssues from './SyncIssues.vue'

test('opens and closes the panel its button controls', async () => {
  const wrapper = mount(SyncIssues, {
    props: { label: '2 things wait' },
    slots: { default: '<p>Details</p>' },
    attachTo: document.body,
  })
  const button = wrapper.get('button')
  const panel = wrapper.get(`#${button.attributes('aria-controls')}`)
  expect(button.text()).toBe('2 things wait')
  expect(panel.isVisible()).toBe(false)

  await button.trigger('click')
  expect(panel.isVisible()).toBe(true)
  expect(panel.text()).toBe('Details')
  expect(button.attributes('aria-expanded')).toBe('true')

  await button.trigger('click')
  expect(panel.isVisible()).toBe(false)
  wrapper.unmount()
})

test.each([
  [false, true],
  [true, false],
])('inline %s: the panel floats %s', (inline, floats) => {
  const wrapper = mount(SyncIssues, { props: { label: '1 thing waits', inline } })
  const panel = wrapper.get(`#${wrapper.get('button').attributes('aria-controls')}`)

  expect(panel.classes('absolute')).toBe(floats)
})

test('scrolls the opened panel into view, not the closed one', async () => {
  const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => undefined)
  const wrapper = mount(SyncIssues, { props: { label: '1 thing waits', inline: true } })

  await wrapper.get('button').trigger('click')
  await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' }))
  await wrapper.get('button').trigger('click')

  expect(scrollIntoView).toHaveBeenCalledTimes(1)
  scrollIntoView.mockRestore()
})
