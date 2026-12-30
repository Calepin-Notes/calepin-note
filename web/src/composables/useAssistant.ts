import { onBeforeUnmount, ref, watch, type ShallowRef } from 'vue'
import type { EditorView } from '@codemirror/view'
import { streamEdit } from '@/api/assistant'
import {
  acceptAssistantProposal,
  appendAssistantProposal,
  assistantSession,
  dismissAssistant,
  finishAssistantProposal,
  startAssistantProposal,
  type AssistantSession,
} from '@/editor/assistant'
import { AssistantError, type AssistantErrorCode } from '@/helpers/assistant_errors'
import { buildEditRequest, cleanProposal } from '@/helpers/assistant_prompts'
import { useAssistantStore } from '@/stores/assistant'

export interface AssistantSource {
  view: ShallowRef<EditorView | null>
  /** The editor's assistant session, as `useCodeMirror` reports it. */
  session: ShallowRef<AssistantSession | null>
  /** Title of the open note, sent as context. */
  title: () => string
}

export interface AssistantFailure {
  code: AssistantErrorCode
  detail: string
}

/**
 * Runs the inline AI assistant of an editor (SPEC §8.7): sends the request
 * for the session's passage to the user's provider, feeds the reply to the
 * editor as ghost text, and aborts the call as soon as the session goes
 * (Escape, an edit of the passage, another note).
 */
export function useAssistant(source: AssistantSource) {
  const store = useAssistantStore()
  const failure = ref<AssistantFailure | null>(null)
  let call: { id: number; controller: AbortController } | null = null

  function abort(): void {
    call?.controller.abort()
    call = null
  }

  watch(source.session, (session) => {
    if (call && session?.id !== call.id) abort()
    if (session?.phase === 'prompt') failure.value = null
  })
  onBeforeUnmount(abort)

  function fail(view: EditorView, id: number, error: unknown): void {
    if (assistantSession(view.state)?.id === id) dismissAssistant(view)
    failure.value =
      error instanceof AssistantError
        ? { code: error.code, detail: error.detail }
        : { code: 'provider', detail: '' }
  }

  /** Asks for the change of the session's passage; the proposal streams into the editor. */
  async function submit(instruction: string): Promise<void> {
    const view = source.view.value
    const session = source.session.value
    if (!view || session?.phase !== 'prompt' || instruction.trim() === '') return
    const { id, from, to } = session
    const request = buildEditRequest({
      title: source.title(),
      body: view.state.doc.toString(),
      from,
      to,
      instruction,
    })
    const controller = new AbortController()
    call = { id, controller }
    let reply = ''
    startAssistantProposal(view, id)
    view.focus()
    try {
      await streamEdit({
        settings: store.settingsForCall(),
        keys: store.keys,
        request,
        signal: controller.signal,
        onText: (text) => {
          reply += text
          appendAssistantProposal(view, id, text)
        },
      })
      const proposal = cleanProposal(reply)
      if (proposal === '') throw new AssistantError('empty')
      finishAssistantProposal(view, id, proposal)
    } catch (error) {
      if (!controller.signal.aborted) fail(view, id, error)
    } finally {
      if (call?.controller === controller) call = null
    }
  }

  function run(command: typeof dismissAssistant): void {
    const view = source.view.value
    if (!view) return
    command(view)
    view.focus()
  }

  return {
    failure,
    submit,
    accept: () => run(acceptAssistantProposal),
    dismiss: () => run(dismissAssistant),
    clearFailure: () => (failure.value = null),
  }
}
