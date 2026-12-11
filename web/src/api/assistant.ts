import {
  assistantBaseUrl,
  assistantKey,
  assistantModel,
  endpointUrl,
  type AssistantKeys,
  type AssistantSettings,
} from '@/helpers/assistant_settings'
import type { EditRequest } from '@/helpers/assistant_prompts'
import { openaiFailure, openaiStreamEvent, statusFailure } from '@/helpers/assistant_errors'
import { AssistantError } from '@/helpers/assistant_errors'
import { sseData } from '@/helpers/sse'

/**
 * Calls to the user's AI provider (SPEC §8.7, §9). They leave straight from
 * the device with the user's own key: nothing here goes through our server,
 * hence no session cookie and no CSRF header. The reply is streamed.
 */
export interface EditCall {
  settings: AssistantSettings
  keys: AssistantKeys
  request: EditRequest
  signal: AbortSignal
  /** Called with each piece of the reply as it arrives. */
  onText: (text: string) => void
  /** Replaced in tests; the browser's `fetch` otherwise. */
  fetch?: typeof globalThis.fetch
}

/** Room for a rewritten passage plus the model's own reasoning. */
const maxTokens = 32_000

const fallbackBeta = 'server-side-fallback-2026-07-01'

const stopFailures: Record<string, AssistantError> = {
  refusal: new AssistantError('refused'),
  max_tokens: new AssistantError('truncated'),
}

async function streamAnthropic(call: EditCall): Promise<void> {
  // Loaded on first use: most sessions never call the assistant.
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic({
    apiKey: assistantKey(call.settings, call.keys),
    // The key is the user's own, kept on their device (SPEC §9).
    dangerouslyAllowBrowser: true,
    fetch: call.fetch,
  })
  try {
    const stream = client.beta.messages.stream(
      {
        model: assistantModel(call.settings),
        max_tokens: maxTokens,
        // A request the model declines is retried by the provider on the
        // model it names as fallback; ignored by models without one.
        betas: [fallbackBeta],
        fallbacks: 'default',
        system: call.request.system,
        messages: [{ role: 'user', content: call.request.user }],
      },
      { signal: call.signal }
    )
    stream.on('text', call.onText)
    const message = await stream.finalMessage()
    const failure = stopFailures[message.stop_reason ?? '']
    if (failure) throw failure
  } catch (error) {
    if (error instanceof AssistantError) throw error
    if (error instanceof Anthropic.APIUserAbortError) throw error
    if (error instanceof Anthropic.APIConnectionError) throw new AssistantError('network')
    if (error instanceof Anthropic.APIError) throw statusFailure(error.status ?? 0, error.message)
    throw error
  }
}

async function streamOpenai(call: EditCall): Promise<void> {
  const key = assistantKey(call.settings, call.keys)
  const send = call.fetch ?? globalThis.fetch
  const response = await send(endpointUrl(assistantBaseUrl(call.settings), 'chat/completions'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({
      model: assistantModel(call.settings),
      stream: true,
      messages: [
        { role: 'system', content: call.request.system },
        { role: 'user', content: call.request.user },
      ],
    }),
    signal: call.signal,
  }).catch((error: unknown) => {
    throw call.signal.aborted ? error : new AssistantError('network')
  })
  if (!response.ok || !response.body) throw await openaiFailure(response)
  try {
    for await (const data of sseData(response.body)) {
      const event = openaiStreamEvent(data)
      if (event.text) call.onText(event.text)
      if (event.failure) throw event.failure
    }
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
