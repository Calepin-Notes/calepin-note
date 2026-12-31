import { isolateHistory } from '@codemirror/commands'
import {
  Facet,
  Prec,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
  type StateCommand,
  type Transaction,
} from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'
import { fitProposal } from '@/helpers/assistant_prompts'
import { editorLabelsFacet } from './facets'
import { appKeymap } from './plugin_keys'

/**
 * Inline AI assistant inside the editor (SPEC §8.7). A session follows one
 * selected passage: first the prompt (drawn by the app next to it), then the
 * proposal, written as ghost text after the passage while it streams in.
 * Tab replaces the passage with the proposal, Escape drops the session. A
 * request that failed keeps its passage, so it can be sent again. The
 * call to the provider is made by the app (`useAssistant`): this extension
 * only holds the state, draws it and handles the keys.
 */
export type AssistantPhase = 'prompt' | 'loading' | 'ready' | 'failed'

export interface AssistantSession {
  id: number
  /** The passage, following the edits made around it. */
  from: number
  to: number
  phase: AssistantPhase
  /** The proposal so far (complete once `ready`). */
  text: string
}

/** Set while the assistant can be used (switched on and configured on this device). */
export const assistantEnabledFacet = Facet.define<boolean, boolean>({
  combine: (values) => values.some(Boolean),
})

const openSession = StateEffect.define<AssistantSession>()
const startProposal = StateEffect.define<number>()
const appendProposal = StateEffect.define<{ id: number; text: string }>()
const finishProposal = StateEffect.define<{ id: number; text: string }>()
const failProposal = StateEffect.define<number>()
const closeSession = StateEffect.define<null>()

type Session = AssistantSession | null

function applyEffect(session: Session, effect: StateEffect<unknown>): Session {
  if (effect.is(openSession)) return effect.value
  if (effect.is(closeSession)) return null
  if (!session) return null
  if (effect.is(startProposal) && effect.value === session.id)
    return { ...session, phase: 'loading', text: '' }
  const ownsProposal = session.phase === 'loading'
  if (effect.is(appendProposal) && effect.value.id === session.id && ownsProposal)
    return { ...session, text: session.text + effect.value.text }
  if (effect.is(finishProposal) && effect.value.id === session.id && ownsProposal)
    return { ...session, phase: 'ready', text: effect.value.text }
  if (effect.is(failProposal) && effect.value === session.id) return { ...session, phase: 'failed', text: '' }
  return session
}

/** The session after an edit: dropped when the passage itself was touched. */
function mapSession(session: AssistantSession, transaction: Transaction): Session {
  if (transaction.changes.touchesRange(session.from, session.to)) return null
  const from = transaction.changes.mapPos(session.from, 1)
  const to = transaction.changes.mapPos(session.to, -1)
  return from < to ? { ...session, from, to } : null
}

function nextSession(session: Session, transaction: Transaction): Session {
  const mapped = session && transaction.docChanged ? mapSession(session, transaction) : session
  return transaction.effects.reduce(applyEffect, mapped)
}

class GhostWidget extends WidgetType {
  constructor(
    private readonly text: string,
    private readonly pending: boolean
  ) {
    super()
  }

  override eq(other: GhostWidget): boolean {
    return other.text === this.text && other.pending === this.pending
  }

  toDOM(): HTMLElement {
    const ghost = document.createElement('span')
    ghost.className = 'cm-assistant-ghost'
    ghost.dataset.testid = 'assistant-ghost'
    ghost.dataset.pending = String(this.pending)
    // Announced once ready (`EditorView.announce`), not read letter by letter while it streams.
    ghost.setAttribute('aria-hidden', 'true')
    ghost.textContent = this.text
    return ghost
  }
}

const targetMark = Decoration.mark({ class: 'cm-assistant-target' })
const replacedMark = Decoration.mark({ class: 'cm-assistant-replaced' })

function decorationsOf(state: EditorState, session: Session): DecorationSet {
  if (!session) return Decoration.none
  if (session.phase === 'prompt' || session.phase === 'failed') {
    return Decoration.set([targetMark.range(session.from, session.to)])
  }
  const loading = state.facet(editorLabelsFacet)?.assistant.loading ?? ''
  const pending = session.phase === 'loading'
  const ghost = Decoration.widget({
    widget: new GhostWidget(session.text || loading, pending),
    side: 1,
  })
  return Decoration.set([replacedMark.range(session.from, session.to), ghost.range(session.to)])
}

const assistantField = StateField.define<Session>({
  create: () => null,
  update: nextSession,
  provide: (field) =>
    EditorView.decorations.compute([field, editorLabelsFacet], (state) =>
      decorationsOf(state, state.field(field))
    ),
})

/** The assistant session of the editor, if any. */
export function assistantSession(state: EditorState): Session {
  return state.field(assistantField, false) ?? null
}

let nextSessionId = 0

/**
 * Opens the assistant on the selected passage. Unavailable (the key goes on
 * to the next binding) without a selection, with several, in a read-only
 * note, or while the assistant is off.
 */
export const openAssistant: StateCommand = ({ state, dispatch }) => {
  const { main, ranges } = state.selection
  const usable = state.facet(assistantEnabledFacet) && !state.readOnly && ranges.length === 1 && !main.empty
  if (!usable) return false
  const id = (nextSessionId += 1)
  dispatch(
    state.update({ effects: openSession.of({ id, from: main.from, to: main.to, phase: 'prompt', text: '' }) })
  )
  return true
}

/** The request left: the ghost text shows that the proposal is being written. */
export function startAssistantProposal(view: EditorView, id: number): void {
  view.dispatch({ effects: startProposal.of(id) })
}

/** The request failed: what came of the proposal goes, the passage stays marked for another try. */
export function failAssistantProposal(view: EditorView, id: number): void {
  view.dispatch({ effects: failProposal.of(id) })
}

/** A piece of the reply arrived (ignored once the session is gone). */
export function appendAssistantProposal(view: EditorView, id: number, text: string): void {
  if (assistantSession(view.state)?.id === id) view.dispatch({ effects: appendProposal.of({ id, text }) })
}

/** The reply is complete: `text` is the proposal as it would stand in the note. */
export function finishAssistantProposal(view: EditorView, id: number, text: string): void {
  if (assistantSession(view.state)?.id !== id) return
  const label = view.state.facet(editorLabelsFacet)?.assistant.ready(text)
  view.dispatch({
    effects: [finishProposal.of({ id, text }), ...(label ? [EditorView.announce.of(label)] : [])],
  })
}

/** Tab: replaces the passage with the proposal, as one undo step of its own. */
export const acceptAssistantProposal: StateCommand = ({ state, dispatch }) => {
  const session = assistantSession(state)
  if (session?.phase !== 'ready' || state.readOnly) return false
  const insert = fitProposal(state.sliceDoc(session.from, session.to), session.text)
  dispatch(
    state.update({
      changes: { from: session.from, to: session.to, insert },
      selection: { anchor: session.from + insert.length },
      effects: closeSession.of(null),
      annotations: isolateHistory.of('full'),
      userEvent: 'input.assistant',
      scrollIntoView: true,
    })
  )
  return true
}

/** Escape: drops the session, whatever its phase (the app then aborts the call). */
export const dismissAssistant: StateCommand = ({ state, dispatch }) => {
  if (!assistantSession(state)) return false
  dispatch(state.update({ effects: closeSession.of(null) }))
  return true
}

const assistantKeymap = Prec.highest(
  appKeymap([
    { key: 'Tab', run: acceptAssistantProposal },
    { key: 'Escape', run: dismissAssistant },
  ])
)

const assistantTheme = EditorView.baseTheme({
  '.cm-assistant-target': { backgroundColor: 'var(--color-selected)' },
  '.cm-assistant-replaced': { textDecoration: 'line-through', color: 'var(--color-ink-soft)' },
  '.cm-assistant-ghost': {
    whiteSpace: 'pre-wrap',
    color: 'var(--color-ink-soft)',
    fontStyle: 'italic',
    paddingLeft: '0.5ch',
  },
  '.cm-assistant-ghost[data-pending="true"]': { opacity: '0.7' },
})

/** The assistant's state, drawing and keys (inert until a session is opened). */
export function assistant(): Extension {
  return [assistantField, assistantKeymap, assistantTheme]
}

/** The part that follows the settings: with it, `openAssistant` works. */
export function assistantEnabledExtension(enabled: boolean | undefined): Extension {
  return enabled ? assistantEnabledFacet.of(true) : []
}
