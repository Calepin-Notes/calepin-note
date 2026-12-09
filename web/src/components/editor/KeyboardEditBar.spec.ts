import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { editBarCommands } from '@/editor/edit_bar'
import { insertLink, toggleBold, toggleHighlight } from '@/editor/formatting'
import { tableCommands } from '@/editor/tables'
import { testI18n } from '@/test/i18n'
import KeyboardEditBar from './KeyboardEditBar.vue'

function mountBar(props: { bottom?: number; inTable?: boolean } = {}) {
  return mount(KeyboardEditBar, {
    props: { bottom: props.bottom ?? 0, inTable: props.inTable ?? false },
    global: { plugins: [testI18n()] },
  })
}

test('offers the edit bar buttons in a labelled toolbar', () => {
  const wrapper = mountBar()

  const toolbar = wrapper.get('[role="toolbar"][aria-label="Editing"]')
  expect(toolbar.findAll('button').map((button) => button.attributes('aria-label'))).toEqual([
    'Insert (slash commands)',
    'Bold',
    'Italic',
    'Link',
    'Highlight',
    'Outdent',
    'Indent',
    'Undo',
    'Redo',
  ])
})

test.each([
  ['Bold', toggleBold],
  ['Link', insertLink],
  ['Highlight', toggleHighlight],
  ['Insert (slash commands)', editBarCommands.slash],
  ['Indent', editBarCommands.indent],
  ['Undo', editBarCommands.undo],
])('the %s button runs its editor command', async (label, command) => {
  const wrapper = mountBar()

  await wrapper.get(`button[aria-label="${label}"]`).trigger('click')

  expect(wrapper.emitted('run')?.[0]?.[0]).toBe(command)
})

test('sits right above the keyboard', () => {
  const wrapper = mountBar({ bottom: 320 })

  const bar = wrapper.get('[data-testid="keyboard-edit-bar"]')
  expect(bar.attributes('style')).toContain('bottom: 320px')
  expect(bar.classes()).not.toContain('pb-safe')
})

test('keeps clear of the home indicator without a keyboard measured', () => {
  const wrapper = mountBar({ bottom: 0 })

  expect(wrapper.get('[data-testid="keyboard-edit-bar"]').classes()).toContain('pb-safe')
})

test('pressing a button does not take the focus from the editor', async () => {
  const wrapper = mountBar()
  const event = new Event('pointerdown', { bubbles: true, cancelable: true })

  wrapper.get('button[aria-label="Bold"]').element.dispatchEvent(event)

  expect(event.defaultPrevented).toBe(true)
})

test('shows the table tools only in a table, and runs them', async () => {
  expect(mountBar().find('[data-testid="table-toolbar"]').exists()).toBe(false)
  const wrapper = mountBar({ inTable: true })

  await wrapper.get('button[aria-label="Add a row below"]').trigger('click')

  expect(wrapper.emitted('run')?.[0]?.[0]).toBe(tableCommands.insertRowAfter)
  expect(wrapper.get('[data-testid="table-toolbar"]').classes()).toContain('overflow-x-auto')
})
