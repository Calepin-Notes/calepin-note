import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { EditorView } from '@codemirror/view'
import { streamEdit, type EditCall } from '@/api/assistant'
import { openAssistant } from '@/editor/assistant'
import { AssistantError } from '@/helpers/assistant_errors'
import { presetInstructions } from '@/helpers/assistant_prompts'
import { defaultEditorPreferences } from '@/helpers/editor_preferences'
import { useAssistantStore } from '@/stores/assistant'
import { stubScreen } from '@/test/media'
import { testI18n } from '@/test/i18n'
import NoteEditor from './NoteEditor.vue'

vi.mock('@/api/url_title', () => ({ fetchUrlTitle: vi.fn() }))
vi.mock('@/api/assistant', () => ({ streamEdit: vi.fn() }))

/**
 * The inline AI assistant inside the note editor (SPEC §8.7), with the
 * provider replaced by the test: prompt, streamed ghost text, Tab, Escape.
 */
let wrapper: VueWrapper | null = null

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  stubScreen(1280)
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.mocked(streamEdit).mockReset()
  vi.unstubAllGlobals()
})

function turnOn(): void {
  const assistant = useAssistantStore()
  assistant.update('enabled', true)
  assistant.setKey('anthropic', 'sk-ant-test')
}

function mountEditor(body: string): { editor: VueWrapper; view: EditorView } {
  wrapper = mount(NoteEditor, {
    props: { noteId: 'n1', title: 'Trip', body, preferences: defaultEditorPreferences },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
  const content = wrapper.get('.cm-content').element as HTMLElement
  const view = EditorView.findFromDOM(content)
  if (!view) throw new Error('No editor view')
  // happy-dom fires `selectionchange` synchronously, inside CodeMirror's own update, once the
  // editor holds the focus: a real browser does not. The focus is covered by the Playwright test.
  vi.spyOn(view, 'focus').mockImplementation(() => undefined)
  return { editor: wrapper, view }
}

/** Selects `text` in the editor and opens the assistant on it. */
async function openOn(view: EditorView, text: string): Promise<void> {
  const from = view.state.doc.toString().indexOf(text)
  view.dispatch({ selection: { anchor: from, head: from + text.length } })
  openAssistant(view)
  await flushPromises()
}

interface Provider {
  calls: EditCall[]
  /** Sends a piece of the reply. */
  send: (text: string) => void
  finish: () => Promise<void>
  fail: (error: unknown) => Promise<void>
}

/** A provider whose reply the test writes piece by piece. */
function fakeProvider(): Provider {
  const calls: EditCall[] = []
  let settle: { resolve: () => void; reject: (error: unknown) => void } | null = null
  vi.mocked(streamEdit).mockImplementation((call) => {
    calls.push(call)
    return new Promise<void>((resolve, reject) => {
      settle = { resolve, reject }
    })
  })
  return {
    calls,
    send: (text) => calls.at(-1)?.onText(text),
    finish: async () => {
      settle?.resolve()
      await flushPromises()
    },
    fail: async (error) => {
      settle?.reject(error)
      await flushPromises()
    },
  }
}

const prompt = (editor: VueWrapper) => editor.find('[data-testid="assistant-prompt"]')
const ghost = (editor: VueWrapper) => editor.find('[data-testid="assistant-ghost"]')
const bar = (editor: VueWrapper) => editor.find('[data-testid="assistant-proposal"]')

test('the assistant cannot be opened while it is off', async () => {
  const { editor, view } = mountEditor('one two three')

  await openOn(view, 'two')

  expect(prompt(editor).exists()).toBe(false)
})

test('a preset sends the passage with the note as context and shows the streamed proposal', async () => {
  turnOn()
  const provider = fakeProvider()
  const { editor, view } = mountEditor('one two three')
  await openOn(view, 'two')

  await prompt(editor).get('[data-preset="fix"]').trigger('click')
  provider.send('TW')
  provider.send('O')
  await flushPromises()

  expect(provider.calls).toHaveLength(1)
  expect(provider.calls[0]?.request.user).toContain('Note title: Trip')
  expect(provider.calls[0]?.request.user).toContain('<passage>\ntwo\n</passage>')
  expect(provider.calls[0]?.request.user).toContain(presetInstructions.fix)
  expect(provider.calls[0]?.keys.anthropic).toBe('sk-ant-test')
  expect(prompt(editor).exists()).toBe(false)
  expect(ghost(editor).text()).toBe('TWO')
  expect(bar(editor).text()).toContain('The assistant is writing a proposal…')
  expect(editor.emitted('change')).toBeUndefined()
})

test('accepting the finished proposal replaces the passage', async () => {
  turnOn()
  const provider = fakeProvider()
  const { editor, view } = mountEditor('one two three')
  await openOn(view, 'two')
  await prompt(editor).get('input').setValue('Uppercase it')
  await prompt(editor).get('form').trigger('submit')
  provider.send('TWO\n')
  await provider.finish()

  expect(bar(editor).text()).toContain('Proposal ready')
  await bar(editor).findAll('button')[0]?.trigger('click')

  expect(provider.calls[0]?.request.user).toContain('<instruction>\nUppercase it\n</instruction>')
  expect(editor.emitted('change')?.at(-1)?.[0]).toBe('one TWO three')
  expect(bar(editor).exists()).toBe(false)
  expect(ghost(editor).exists()).toBe(false)
})

test('discarding the proposal leaves the note as it was', async () => {
  turnOn()
  const provider = fakeProvider()
  const { editor, view } = mountEditor('one two three')
  await openOn(view, 'two')
  await prompt(editor).get('[data-preset="summarize"]').trigger('click')
  provider.send('TWO')
  await provider.finish()

  await bar(editor).findAll('button')[1]?.trigger('click')

  expect(view.state.doc.toString()).toBe('one two three')
  expect(editor.emitted('change')).toBeUndefined()
  expect(bar(editor).exists()).toBe(false)
})

test('stopping while the proposal is written aborts the call', async () => {
  turnOn()
  const provider = fakeProvider()
  const { editor, view } = mountEditor('one two three')
  await openOn(view, 'two')
  await prompt(editor).get('[data-preset="fix"]').trigger('click')

  await bar(editor).get('button').trigger('click')
  await flushPromises()

  expect(provider.calls[0]?.signal.aborted).toBe(true)
  expect(bar(editor).exists()).toBe(false)
  expect(editor.find('[data-testid="assistant-error"]').exists()).toBe(false)
})

test('cancelling the prompt sends nothing', async () => {
  turnOn()
  const provider = fakeProvider()
  const { editor, view } = mountEditor('one two three')
  await openOn(view, 'two')

  await prompt(editor).trigger('keydown', { key: 'Escape' })

  expect(prompt(editor).exists()).toBe(false)
  expect(provider.calls).toHaveLength(0)
})

test('a refused key drops the proposal and says what to do', async () => {
  turnOn()
  const provider = fakeProvider()
  const { editor, view } = mountEditor('one two three')
  await openOn(view, 'two')
  await prompt(editor).get('[data-preset="fix"]').trigger('click')

  await provider.fail(new AssistantError('unauthorized'))

  const alert = editor.get('[data-testid="assistant-error"]')
  expect(alert.text()).toContain('The AI provider refused the key. Check it in the settings.')
  expect(ghost(editor).exists()).toBe(false)
  expect(view.state.doc.toString()).toBe('one two three')
  await alert.get('button').trigger('click')
  expect(editor.find('[data-testid="assistant-error"]').exists()).toBe(false)
})

test('a provider error shows what the provider said', async () => {
  turnOn()
  const provider = fakeProvider()
  const { editor, view } = mountEditor('one two three')
  await openOn(view, 'two')
  await prompt(editor).get('[data-preset="fix"]').trigger('click')

  await provider.fail(new AssistantError('provider', 'model not found'))

  expect(editor.get('[data-testid="assistant-error"]').text()).toContain(
    'The AI provider returned an error. (model not found)'
  )
})

test('an empty reply is an error, not an empty replacement', async () => {
  turnOn()
  const provider = fakeProvider()
  const { editor, view } = mountEditor('one two three')
  await openOn(view, 'two')
  await prompt(editor).get('[data-preset="fix"]').trigger('click')
  provider.send('\n\n')

  await provider.finish()

  expect(editor.get('[data-testid="assistant-error"]').text()).toContain('empty reply')
  expect(view.state.doc.toString()).toBe('one two three')
})

test('a failure does not follow the user to another note', async () => {
  turnOn()
  const provider = fakeProvider()
  const { editor, view } = mountEditor('one two three')
  await openOn(view, 'two')
  await prompt(editor).get('[data-preset="fix"]').trigger('click')
  await provider.fail(new AssistantError('provider', 'boom'))

  await editor.setProps({ noteId: 'n2', body: 'another note' })

  expect(editor.find('[data-testid="assistant-error"]').exists()).toBe(false)
})
