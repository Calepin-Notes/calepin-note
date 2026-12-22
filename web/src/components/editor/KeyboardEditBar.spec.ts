import { expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { openAssistant } from '@/editor/assistant'
import { editBarCommands } from '@/editor/edit_bar'
import { formatCommands } from '@/editor/format_actions'
import { insertLink, toggleBold, toggleCode, toggleHighlight } from '@/editor/formatting'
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
    'Code',
    'Link',
    'Highlight',
    'Heading 1',
    'Heading 2',
    'Heading 3',
    'Bulleted list',
    'Numbered list',
    'Task',
    'Alert',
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
  ['Code', toggleCode],
  ['Heading 1', formatCommands.h1],
  ['Heading 3', formatCommands.h3],
  ['Bulleted list', formatCommands.bullet],
  ['Numbered list', formatCommands.ordered],
  ['Task', formatCommands.task],
  ['Alert', formatCommands.alert],
  ['Insert (slash commands)', editBarCommands.slash],
  ['Indent', editBarCommands.indent],
  ['Undo', editBarCommands.undo],
])('the %s button runs its editor command', async (label, command) => {
  const wrapper = mountBar()

  await wrapper.get(`button[aria-label="${label}"]`).trigger('click')

  expect(wrapper.emitted('run')?.[0]?.[0]).toBe(command)
})

test('scrolls sideways rather than wrapping its buttons on a narrow screen', () => {
  const wrapper = mountBar()

  expect(wrapper.get('[role="toolbar"][aria-label="Editing"]').classes()).toEqual(
    expect.arrayContaining(['flex', 'overflow-x-auto'])
  )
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

test('offers the AI assistant first when it is on', async () => {
  const wrapper = mount(KeyboardEditBar, {
    props: { bottom: 0, inTable: false, assistant: true, hasSelection: true },
    global: { plugins: [testI18n()] },
  })
  const first = wrapper.get('[role="toolbar"][aria-label="Editing"]').findAll('button')[0]

  expect(first?.attributes('aria-label')).toBe('Edit with AI (Ctrl/Cmd+Alt+A)')
  await first?.trigger('click')

  expect(wrapper.emitted('run')?.[0]?.[0]).toBe(openAssistant)
})

test('has no AI assistant button while it is off', () => {
  const wrapper = mountBar()

  expect(wrapper.find('button[aria-label="Edit with AI (Ctrl/Cmd+Alt+A)"]').exists()).toBe(false)
})

test('the AI assistant button is disabled without a selected passage', () => {
  const wrapper = mount(KeyboardEditBar, {
    props: { bottom: 0, inTable: false, assistant: true },
    global: { plugins: [testI18n()] },
  })

  const button = wrapper.get('button[aria-label="Edit with AI (Ctrl/Cmd+Alt+A)"]')

  expect(button.attributes('disabled')).toBeDefined()
})

test('fades the side where more buttons follow', async () => {
  const width = vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(500)

  const wrapper = mountBar()
  await wrapper.vm.$nextTick()

  expect(wrapper.get('[role="toolbar"][aria-label="Editing"]').classes()).toContain('mask-r-from-90%')
  width.mockRestore()
})
