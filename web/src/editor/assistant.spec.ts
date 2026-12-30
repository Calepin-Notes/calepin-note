import { afterEach, expect, test } from 'vitest'
import { history, undo } from '@codemirror/commands'
import { EditorSelection, EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import {
  acceptAssistantProposal,
  appendAssistantProposal,
  assistant,
  assistantEnabledExtension,
  assistantSession,
  dismissAssistant,
  failAssistantProposal,
  finishAssistantProposal,
  openAssistant,
  startAssistantProposal,
} from './assistant'
import { editorLabelsFacet, type EditorLabels } from './facets'

const labels = {
  assistant: { loading: 'Writing…', ready: (proposal: string) => `Ready: ${proposal}` },
} as EditorLabels

let view: EditorView | null = null
afterEach(() => {
  view?.destroy()
  view = null
  document.body.innerHTML = ''
})

interface Options {
  enabled?: boolean
  readOnly?: boolean
}

/** An editor on `doc` with `selected` selected (the whole of it by default). */
function editorOn(
  doc: string,
  selected = doc,
  { enabled = true, readOnly = false }: Options = {}
): EditorView {
  const from = doc.indexOf(selected)
  view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc,
      selection: EditorSelection.single(from, from + selected.length),
      extensions: [
        history(),
        assistant(),
        assistantEnabledExtension(enabled),
        editorLabelsFacet.of(labels),
        EditorState.readOnly.of(readOnly),
        EditorState.allowMultipleSelections.of(true),
      ],
    }),
  })
  return view
}

/** Opens a session and brings it to a ready proposal. */
function propose(target: EditorView, text: string): number {
  openAssistant(target)
  const id = assistantSession(target.state)?.id ?? -1
  startAssistantProposal(target, id)
  appendAssistantProposal(target, id, text)
  finishAssistantProposal(target, id, text)
  return id
}

const ghost = () => document.querySelector<HTMLElement>('[data-testid="assistant-ghost"]')

function press(target: EditorView, key: string): boolean {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  target.contentDOM.dispatchEvent(event)
  return event.defaultPrevented
}

test('opens a session on the selected passage, in the prompt phase', () => {
  const target = editorOn('one two three', 'two')

  expect(openAssistant(target)).toBe(true)

  expect(assistantSession(target.state)).toMatchObject({ from: 4, to: 7, phase: 'prompt', text: '' })
  expect(document.querySelector('.cm-assistant-target')?.textContent).toBe('two')
  expect(ghost()).toBeNull()
})

test('does not open without a selection', () => {
  const target = editorOn('one two', '')

  expect(openAssistant(target)).toBe(false)
  expect(assistantSession(target.state)).toBeNull()
})

test('does not open while the assistant is off', () => {
  const target = editorOn('one two', 'two', { enabled: false })

  expect(openAssistant(target)).toBe(false)
})

test('does not open in a read-only note', () => {
  const target = editorOn('one two', 'two', { readOnly: true })

  expect(openAssistant(target)).toBe(false)
})

test('does not open with several selections', () => {
  const target = editorOn('one two', 'two')
  target.dispatch({
    selection: EditorSelection.create([EditorSelection.range(0, 3), EditorSelection.range(4, 7)]),
    effects: [],
  })

  expect(openAssistant(target)).toBe(false)
})

test('shows that the proposal is being written, then streams it as ghost text', () => {
  const target = editorOn('one two three', 'two')
  openAssistant(target)
  const id = assistantSession(target.state)?.id ?? -1

  startAssistantProposal(target, id)
  expect(ghost()?.textContent).toBe('Writing…')
  expect(ghost()?.dataset.pending).toBe('true')
  appendAssistantProposal(target, id, 'TW')
  appendAssistantProposal(target, id, 'O')

  expect(assistantSession(target.state)).toMatchObject({ phase: 'loading', text: 'TWO' })
  expect(ghost()?.textContent).toBe('TWO')
  expect(document.querySelector('.cm-assistant-replaced')?.textContent).toBe('two')
  expect(target.state.doc.toString()).toBe('one two three')
})

test('a finished proposal is ready, with the cleaned text, and is announced', () => {
  const target = editorOn('one two three', 'two')
  openAssistant(target)
  const id = assistantSession(target.state)?.id ?? -1
  startAssistantProposal(target, id)
  appendAssistantProposal(target, id, '\nTWO\n')

  finishAssistantProposal(target, id, 'TWO')

  expect(assistantSession(target.state)).toMatchObject({ phase: 'ready', text: 'TWO' })
  expect(ghost()?.dataset.pending).toBe('false')
  expect(document.querySelector('.cm-announced')?.textContent).toBe('Ready: TWO')
})

test('Tab replaces the passage with the proposal and closes the session', () => {
  const target = editorOn('one two three', 'two')
  propose(target, 'TWO')

  expect(press(target, 'Tab')).toBe(true)

  expect(target.state.doc.toString()).toBe('one TWO three')
  expect(target.state.selection.main.head).toBe(7)
  expect(assistantSession(target.state)).toBeNull()
  expect(ghost()).toBeNull()
})

test('one undo gives the passage back', () => {
  const target = editorOn('one two three', 'two')
  propose(target, 'TWO')
  acceptAssistantProposal(target)

  undo(target)

  expect(target.state.doc.toString()).toBe('one two three')
})

test('a replaced selection of whole lines keeps its line break', () => {
  const target = editorOn('first\nsecond\n', 'first\n')
  propose(target, 'FIRST')

  acceptAssistantProposal(target)

  expect(target.state.doc.toString()).toBe('FIRST\nsecond\n')
})

test('Tab is left alone until the proposal is ready', () => {
  const target = editorOn('one two three', 'two')
  openAssistant(target)
  startAssistantProposal(target, assistantSession(target.state)?.id ?? -1)

  expect(acceptAssistantProposal(target)).toBe(false)
  expect(target.state.doc.toString()).toBe('one two three')
})

test('Escape drops the session in any phase and leaves the note untouched', () => {
  const target = editorOn('one two three', 'two')
  propose(target, 'TWO')

  expect(press(target, 'Escape')).toBe(true)

  expect(assistantSession(target.state)).toBeNull()
  expect(target.state.doc.toString()).toBe('one two three')
  expect(dismissAssistant(target)).toBe(false)
})

test('the passage follows an edit made before it', () => {
  const target = editorOn('one two three', 'two')
  propose(target, 'TWO')

  target.dispatch({ changes: { from: 0, insert: 'zero ' } })
  acceptAssistantProposal(target)

  expect(target.state.doc.toString()).toBe('zero one TWO three')
})

test('an edit inside the passage drops the session', () => {
  const target = editorOn('one two three', 'two')
  propose(target, 'TWO')

  target.dispatch({ changes: { from: 5, insert: 'x' } })

  expect(assistantSession(target.state)).toBeNull()
})

test('pieces of a reply that arrive after the session is gone are ignored', () => {
  const target = editorOn('one two three', 'two')
  openAssistant(target)
  const id = assistantSession(target.state)?.id ?? -1
  startAssistantProposal(target, id)
  dismissAssistant(target)

  appendAssistantProposal(target, id, 'late')
  finishAssistantProposal(target, id, 'late')

  expect(assistantSession(target.state)).toBeNull()
})

test('the reply of an earlier session does not leak into a new one', () => {
  const target = editorOn('one two three', 'two')
  openAssistant(target)
  const first = assistantSession(target.state)?.id ?? -1
  startAssistantProposal(target, first)
  dismissAssistant(target)
  openAssistant(target)
  const second = assistantSession(target.state)?.id ?? -1
  startAssistantProposal(target, second)

  appendAssistantProposal(target, first, 'old')

  expect(second).not.toBe(first)
  expect(assistantSession(target.state)).toMatchObject({ id: second, text: '' })
})

test('a failure drops the proposal and keeps the passage marked, until Escape', () => {
  const target = editorOn('one two three', 'two')
  openAssistant(target)
  const id = assistantSession(target.state)?.id ?? -1
  startAssistantProposal(target, id)
  appendAssistantProposal(target, id, 'TW')

  failAssistantProposal(target, id)

  expect(assistantSession(target.state)).toMatchObject({ id, phase: 'failed', from: 4, to: 7, text: '' })
  expect(target.dom.querySelector('.cm-assistant-target')?.textContent).toBe('two')
  expect(target.dom.querySelector('.cm-assistant-ghost')).toBeNull()
  dismissAssistant(target)
  expect(assistantSession(target.state)).toBeNull()
})

test('the failure of an earlier session leaves a new one alone', () => {
  const target = editorOn('one two three', 'two')
  openAssistant(target)
  const first = assistantSession(target.state)?.id ?? -1
  openAssistant(target)

  failAssistantProposal(target, first)

  expect(assistantSession(target.state)?.phase).toBe('prompt')
})
