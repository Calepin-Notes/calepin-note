import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import type { CommandInfo } from '@/commands/types'
import { testI18n } from '@/test/i18n'
import ShortcutRow from './ShortcutRow.vue'

const bold: CommandInfo & { customized: boolean } = {
  id: 'format.bold',
  label: 'commands.format.bold',
  context: 'editor',
  bindings: ['mod+b'],
  customized: false,
}

function mountRow(
  command: Partial<typeof bold> = {},
  problemOf: (binding: string) => string | null = () => null,
  resetProblem: string | null = null,
  warningOf: (binding: string) => string | null = () => null
) {
  return mount(ShortcutRow, {
    props: { command: { ...bold, ...command }, problemOf, resetProblem, warningOf },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
}

const button = (wrapper: ReturnType<typeof mountRow>, text: string) =>
  wrapper.findAll('button').find((candidate) => candidate.text() === text)

test('shows the label and bindings, with labelled actions', () => {
  const wrapper = mountRow()
  expect(wrapper.attributes('data-command')).toBe('format.bold')
  expect(wrapper.text()).toContain('Bold')
  expect(wrapper.findAll('kbd')).toHaveLength(1)
  expect(button(wrapper, 'Change')?.attributes('aria-label')).toBe('Change the shortcut of “Bold”')
  wrapper.unmount()
})

test('says when there is no shortcut and offers no Disable then', () => {
  const wrapper = mountRow({ bindings: [] })
  expect(wrapper.text()).toContain('No shortcut')
  expect(button(wrapper, 'Disable')).toBeUndefined()
  wrapper.unmount()
})

test('marks a custom shortcut and offers to restore it', async () => {
  const wrapper = mountRow({ customized: true })
  expect(wrapper.text()).toContain('Custom')
  await button(wrapper, 'Restore')?.trigger('click')
  expect(wrapper.emitted('reset')).toHaveLength(1)
  wrapper.unmount()
})

test('explains why the default cannot be restored, until it can', async () => {
  const wrapper = mountRow({ customized: true }, undefined, 'Taken by Italic')
  expect(wrapper.text()).not.toContain('Taken by Italic')

  await button(wrapper, 'Restore')?.trigger('click')
  expect(wrapper.get('[role="alert"]').text()).toContain('Taken by Italic')
  expect(wrapper.emitted('reset')).toBeUndefined()

  await wrapper.setProps({ resetProblem: null })
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  await button(wrapper, 'Restore')?.trigger('click')
  expect(wrapper.emitted('reset')).toHaveLength(1)
  wrapper.unmount()
})

test('emits disable', async () => {
  const wrapper = mountRow()
  await button(wrapper, 'Disable')?.trigger('click')
  expect(wrapper.emitted('disable')).toHaveLength(1)
  wrapper.unmount()
})

test('records a new binding, saves it and closes the recorder', async () => {
  const wrapper = mountRow()
  await button(wrapper, 'Change')?.trigger('click')
  await wrapper.get('input').trigger('keydown', { key: 'y', ctrlKey: true, altKey: true, code: 'KeyY' })
  await button(wrapper, 'Save')?.trigger('click')

  expect(wrapper.emitted('save')).toEqual([['mod+alt+y']])
  expect(wrapper.find('[data-testid="shortcut-recorder"]').exists()).toBe(false)
  wrapper.unmount()
})

test('passes the problem check to the recorder, and cancelling closes it', async () => {
  const wrapper = mountRow({}, () => 'Refused')
  await button(wrapper, 'Change')?.trigger('click')
  await wrapper.get('input').trigger('keydown', { key: 'x' })
  expect(wrapper.text()).toContain('Refused')

  await button(wrapper, 'Cancel')?.trigger('click')
  expect(wrapper.find('[data-testid="shortcut-recorder"]').exists()).toBe(false)
  expect(wrapper.emitted('save')).toBeUndefined()
  wrapper.unmount()
})

test('warns about the shortcut in effect, except while another one is recorded', async () => {
  const wrapper = mountRow({}, undefined, null, (binding) =>
    binding === 'mod+b' ? 'Wins over a plugin' : null
  )
  expect(wrapper.get('[role="status"]').text()).toBe('Wins over a plugin')

  await button(wrapper, 'Change')?.trigger('click')
  expect(wrapper.text()).not.toContain('Wins over a plugin')
  wrapper.unmount()
})
