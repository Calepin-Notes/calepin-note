import { onBeforeUnmount, ref, watch, type ShallowRef } from 'vue'
import type { EditorView } from '@codemirror/view'
import { streamEdit } from '@/api/assistant'
import {
  acceptAssistantProposal,
  appendAssistantProposal,
  dismissAssistant,
  failAssistantProposal,
  finishAssistantProposal,
  startAssistantProposal,
  type AssistantSession,
} from '@/editor/assistant'
import { AssistantError, failureOf, type AssistantFailure } from '@/helpers/assistant_errors'
import { buildEditRequest, cleanProposal } from '@/helpers/assistant_prompts'
import { useAssistantStore } from '@/stores/assistant'

export interface AssistantSource {
  view: ShallowRef<EditorView | null>
  /** The editor's assistant session, as `useCodeMirror` reports it. */
  session: ShallowRef<AssistantSession | null>
  /** Title of the open note, sent as context. */
  title: () => string
}

/**
 * Runs the inline AI assistant of an editor (SPEC §8.7): sends the request
 * for the session's passage to the user's provider, feeds the reply to the
 * editor as ghost text, and aborts the call as soon as the session goes
 * (Escape, an edit of the passage, another note). A failure lasts as long
 * as the session it stopped: until then the same request can be sent again.
 */
export function useAssistant(source: AssistantSource) {
  const store = useAssistantStore()
  const failure = ref<AssistantFailure | null>(null)
  /** The last instruction sent, for `retry`. */
  let lastInstruction = ''
  let call: { id: number; controller: AbortController } | null = null

  function abort(): void {
    call?.controller.abort()
    call = null
  }

  watch(source.session, (session) => {
    if (call && session?.id !== call.id) abort()
    if (session?.phase !== 'failed') failure.value = null
  })
  onBeforeUnmount(abort)

  function fail(view: EditorView, id: number, error: unknown): void {
    failAssistantProposal(view, id)
    failure.value = failureOf(error)
  }

  /** Sends `instruction` for the session's passage; the proposal streams into the editor. */
  async function send(view: EditorView, session: AssistantSession, instruction: string): Promise<void> {
    const { id, from, to } = session
    lastInstruction = instruction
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

  /** Asks for the change described in the prompt. */
  async function submit(instruction: string): Promise<void> {
    const view = source.view.value
    const session = source.session.value
    if (!view || session?.phase !== 'prompt' || instruction.trim() === '') return
    await send(view, session, instruction)
  }

  /** Sends the request that failed again, with the note and the settings as they are now. */
  async function retry(): Promise<void> {
    const view = source.view.value
    const session = source.session.value
    if (view && session?.phase === 'failed') await send(view, session, lastInstruction)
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
    retry,
    accept: () => run(acceptAssistantProposal),
    dismiss: () => run(dismissAssistant),
  }
}
