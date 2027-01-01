import {
  anthropicBaseUrl,
  assistantBaseUrl,
  assistantKey,
  endpointUrl,
  providerBaseUrl,
  withinBase,
  type AssistantKeys,
  type AssistantSettings,
} from '@/helpers/assistant_settings'
import { AssistantError, openaiFailure, statusFailure } from '@/helpers/assistant_errors'
import { declareAssistantProvider } from '@/helpers/desktop_provider'

/**
 * How every call reaches the user's AI provider (SPEC §8.7, §9). They leave
 * straight from the device with the user's own key: nothing here goes
 * through our server, hence no session cookie and no CSRF header.
 * In the desktop app they leave from the native side (issue #136): the
 * webview's Content Security Policy lets no provider in, and a provider
 * without CORS headers (a local model) answers there too.
 */
export interface ProviderAccess {
  settings: AssistantSettings
  keys: AssistantKeys
  signal: AbortSignal
  /** Replaced in tests; otherwise `providerFetch` picks it. */
  fetch?: typeof globalThis.fetch
}

/**
 * The `fetch` a call goes through: the browser's on the web; in a native
 * app, the native side's (`assistant_fetch`), only to the configured
 * provider, whose base the native side holds it to as well (issue #205).
 */
async function providerFetch(access: ProviderAccess): Promise<typeof globalThis.fetch> {
  if (access.fetch) return access.fetch
  // Compared in place with a literal, so the web build drops the Tauri code.
  if (import.meta.env.MODE !== 'desktop' && import.meta.env.MODE !== 'mobile') return globalThis.fetch
  const base = providerBaseUrl(access.settings)
  const [{ nativeProviderFetch }] = await Promise.all([
    import('@/api/native_fetch'),
    declareAssistantProvider(base),
  ])
  return withinBase(base, nativeProviderFetch)
}

type AnthropicClient = InstanceType<typeof import('@anthropic-ai/sdk').default>

/** Runs `use` with Anthropic's SDK; its failures come out as `AssistantError`s. */
export async function withAnthropic<T>(
  access: ProviderAccess,
  use: (client: AnthropicClient) => Promise<T>
): Promise<T> {
  // Loaded on first use: most sessions never call the assistant.
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic({
    apiKey: assistantKey(access.settings, access.keys),
    // The key is the user's own, kept on their device (SPEC §9).
    dangerouslyAllowBrowser: true,
    baseURL: anthropicBaseUrl,
    fetch: await providerFetch(access),
  })
  try {
    return await use(client)
  } catch (error) {
    if (error instanceof AssistantError) throw error
    if (error instanceof Anthropic.APIUserAbortError) throw error
    if (error instanceof Anthropic.APIConnectionError) throw new AssistantError('network')
    if (error instanceof Anthropic.APIError) {
      // The provider's own words, without what the SDK adds to them.
      throw statusFailure(error.status ?? 0, error.apiMessage ?? error.message)
    }
    throw error
  }
}

/** Sends a request to `path` of the chosen OpenAI-compatible API; a refused answer is an `AssistantError`. */
export async function sendOpenai(
  access: ProviderAccess,
  path: string,
  body?: Record<string, unknown>
): Promise<Response> {
  const key = assistantKey(access.settings, access.keys)
  const send = await providerFetch(access)
  const response = await send(endpointUrl(assistantBaseUrl(access.settings), path), {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(key ? { authorization: `Bearer ${key}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: access.signal,
  }).catch((error: unknown) => {
    throw access.signal.aborted ? error : new AssistantError('network')
  })
  if (!response.ok) throw await openaiFailure(response)
  return response
}
