import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import AssistantProposalBar from './AssistantProposalBar.vue'

const global = { plugins: [testI18n()] }

test('while the proposal is written, says so and only offers to stop', async () => {
  const wrapper = mount(AssistantProposalBar, { props: { phase: 'loading' }, global })

  expect(wrapper.get('[role="status"]').text()).toBe('The assistant is writing a proposal…')
  expect(wrapper.findAll('button').map((button) => button.text())).toEqual(['Stop'])
  await wrapper.get('button').trigger('click')

  expect(wrapper.emitted('discard')).toHaveLength(1)
})

test('once ready, offers to accept or discard the proposal', async () => {
  const wrapper = mount(AssistantProposalBar, { props: { phase: 'ready' }, global })
  const [accept, discard] = wrapper.findAll('button')

  expect(wrapper.get('[role="status"]').text()).toBe('Proposal ready. Tab accepts it, Esc drops it.')
  await accept?.trigger('click')
  await discard?.trigger('click')

  expect(accept?.text()).toBe('Accept')
  expect(discard?.text()).toBe('Discard')
  expect(wrapper.emitted('accept')).toHaveLength(1)
  expect(wrapper.emitted('discard')).toHaveLength(1)
})

test('sits at the bottom of the editor, or at the top when asked', () => {
  const bottom = mount(AssistantProposalBar, { props: { phase: 'ready' }, global })
  const top = mount(AssistantProposalBar, { props: { phase: 'ready', atTop: true }, global })

  expect(bottom.classes()).toContain('bottom-2')
  expect(top.classes()).toContain('top-2')
})
