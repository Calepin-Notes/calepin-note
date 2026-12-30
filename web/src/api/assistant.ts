import { assistantModel } from '@/helpers/assistant_settings'
import type { EditRequest } from '@/helpers/assistant_prompts'
import { AssistantError, openaiStreamEvent } from '@/helpers/assistant_errors'
import { sseData } from '@/helpers/sse'
import { sendOpenai, withAnthropic, type ProviderAccess } from './assistant_provider'

/**
 * The replacement of a passage, asked of the user's AI provider (SPEC
 * §8.7). The reply is streamed. A model that refuses is not replaced by
 * another one: its refusal is shown as it is (issue #135).
 */
export interface EditCall extends ProviderAccess {
  request: EditRequest
  /** Called with each piece of the reply as it arrives. */
  onText: (text: string) => void
}

/** Room for a rewritten passage plus the model's own reasoning. */
const maxTokens = 32_000

function streamAnthropic(call: EditCall): Promise<void> {
  return withAnthropic(call, async (client) => {
    const stream = client.messages.stream(
      {
        model: assistantModel(call.settings),
        max_tokens: maxTokens,
        system: call.request.system,
        messages: [{ role: 'user', content: call.request.user }],
      },
      { signal: call.signal }
    )
    stream.on('text', call.onText)
    const message = await stream.finalMessage()
    if (message.stop_reason === 'refusal') {
      throw new AssistantError('refused', message.stop_details?.explanation ?? '')
    }
    if (message.stop_reason === 'max_tokens') throw new AssistantError('truncated')
  })
}

/** Reads a chat completion stream to its end; a refusal is told once it is complete. */
async function readCompletion(body: ReadableStream<Uint8Array>, onText: EditCall['onText']): Promise<void> {
  let refusal = ''
  let failure: AssistantError | null = null
  for await (const data of sseData(body)) {
    const event = openaiStreamEvent(data)
    if (event.text) onText(event.text)
    refusal += event.refusal
    failure = event.failure
    if (failure) break
  }
  if (refusal) throw new AssistantError('refused', refusal)
  if (failure) throw failure
}

async function streamOpenai(call: EditCall): Promise<void> {
  const response = await sendOpenai(call, 'chat/completions', {
    model: assistantModel(call.settings),
    stream: true,
    messages: [
      { role: 'system', content: call.request.system },
      { role: 'user', content: call.request.user },
    ],
  })
  if (!response.body) throw new AssistantError('empty')
  try {
    await readCompletion(response.body, call.onText)
  } catch (error) {
    // The connection dropped while the reply was coming in.
    if (error instanceof AssistantError || call.signal.aborted) throw error
    throw new AssistantError('network')
  }
}

/**
 * Asks the chosen provider for the replacement of a passage. Resolves once
 * the reply is complete; rejects with an `AssistantError`, or with the
 * abort error when `signal` was aborted.
 */
export function streamEdit(call: EditCall): Promise<void> {
  return call.settings.provider === 'anthropic' ? streamAnthropic(call) : streamOpenai(call)
}
