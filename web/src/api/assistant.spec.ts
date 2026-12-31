import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  defaultAssistantSettings,
  emptyAssistantKeys,
  type AssistantSettings,
} from '@/helpers/assistant_settings'
import { AssistantError } from '@/helpers/assistant_errors'
import { streamEdit, type EditCall } from './assistant'

/** The desktop app's native `fetch` (Tauri), replaced. */
const native = vi.hoisted(() => ({ nativeProviderFetch: vi.fn() }))
vi.mock('@/api/native_fetch', () => native)
/** Its declaration of the provider's base address (issue #205), replaced. */
const provider = vi.hoisted(() => ({ declareAssistantProvider: vi.fn() }))
vi.mock('@/helpers/desktop_provider', () => provider)

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  native.nativeProviderFetch.mockReset()
  provider.declareAssistantProvider.mockReset()
})

const request = { system: 'SYSTEM', user: 'USER' }

function sse(events: { event?: string; data: unknown }[]): Response {
  const body = events
    .map(({ event, data }) => {
      const payload = typeof data === 'string' ? data : JSON.stringify(data)
      return `${event ? `event: ${event}\n` : ''}data: ${payload}\n\n`
    })
    .join('')
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}

function anthropicReply(texts: string[], stopReason = 'end_turn', explanation?: string): Response {
  const stop_details = explanation ? { type: 'refusal', category: null, explanation } : null
  const usage = { input_tokens: 1, output_tokens: 1 }
  const message = { id: 'msg_1', type: 'message', role: 'assistant', model: 'm', content: [], usage }
  return sse([
    { event: 'message_start', data: { type: 'message_start', message } },
    {
      event: 'content_block_start',
      data: { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    },
    ...texts.map((text) => ({
      event: 'content_block_delta',
      data: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    })),
    { event: 'content_block_stop', data: { type: 'content_block_stop', index: 0 } },
    {
      event: 'message_delta',
      data: {
        type: 'message_delta',
        delta: { stop_reason: stopReason, stop_sequence: null, stop_details },
        usage,
      },
    },
    { event: 'message_stop', data: { type: 'message_stop' } },
  ])
}

function openaiReply(texts: string[], finish = 'stop'): Response {
  return sse([
    ...texts.map((content) => ({ data: { choices: [{ delta: { content }, finish_reason: null }] } })),
    { data: { choices: [{ delta: {}, finish_reason: finish }] } },
    { data: '[DONE]' },
  ])
}

interface Sent {
  url: string
  headers: Headers
  body: Record<string, unknown>
}

/** A `fetch` answering with `respond`, and what it was asked. */
function fakeFetch(respond: () => Response | Promise<Response>) {
  const sent: Sent[] = []
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const sentRequest = new Request(input, init)
    sent.push({
      url: sentRequest.url,
      headers: sentRequest.headers,
      body: JSON.parse(await sentRequest.text()) as Record<string, unknown>,
    })
    return respond()
  })
  return { fetch: fetch as unknown as typeof globalThis.fetch, sent }
}

function callOf(settings: Partial<AssistantSettings>, fetch: typeof globalThis.fetch) {
  const texts: string[] = []
  const call: EditCall = {
    settings: { ...defaultAssistantSettings, enabled: true, ...settings },
    keys: {
      ...emptyAssistantKeys,
      anthropic: ' sk-ant-test ',
      custom: 'sk-openai-test',
      mistral: 'sk-mistral',
    },
    request,
    signal: new AbortController().signal,
    onText: (text) => texts.push(text),
    fetch,
  }
  return { call, texts }
}

async function failureOf(promise: Promise<void>): Promise<AssistantError> {
  const error: unknown = await promise.then(
    () => null,
    (reason: unknown) => reason
  )
  expect(error).toBeInstanceOf(AssistantError)
  return error as AssistantError
}

describe('streamEdit with Anthropic', () => {
  test('sends the request with the user key straight to the provider and streams the reply', async () => {
    const { fetch, sent } = fakeFetch(() => anthropicReply(['Hel', 'lo']))
    const { call, texts } = callOf({}, fetch)

    await streamEdit(call)

    expect(texts.join('')).toBe('Hello')
    expect(sent).toHaveLength(1)
    expect(sent[0]?.url).toBe('https://api.anthropic.com/v1/messages')
    expect(sent[0]?.headers.get('authorization')).toBe('Bearer sk-ant-test')
    expect(sent[0]?.headers.get('anthropic-dangerous-direct-browser-access')).toBe('true')
    expect(sent[0]?.body).toMatchObject({
      model: 'claude-opus-5-5',
      stream: true,
      system: 'SYSTEM',
      messages: [{ role: 'user', content: 'USER' }],
    })
  })

  test('asks for no other model when the chosen one refuses', async () => {
    const { fetch, sent } = fakeFetch(() => anthropicReply(['ok']))

    await streamEdit(callOf({}, fetch).call)

    expect(sent[0]?.headers.get('anthropic-beta')).toBeNull()
    expect(sent[0]?.body).not.toHaveProperty('fallbacks')
  })

  test('fails as refused with the words of the provider', async () => {
    const { fetch, sent } = fakeFetch(() => anthropicReply([], 'refusal', 'Not something I can help with.'))

    const failure = await failureOf(streamEdit(callOf({}, fetch).call))

    expect(failure).toMatchObject({ code: 'refused', detail: 'Not something I can help with.' })
    expect(sent).toHaveLength(1)
  })

  test('fails as unauthorized when the key is refused', async () => {
    const error = { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }
    const { fetch } = fakeFetch(() => Response.json(error, { status: 401 }))

    const failure = await failureOf(streamEdit(callOf({}, fetch).call))

    expect(failure.code).toBe('unauthorized')
  })

  test('fails as a provider error, with its message, on a bad request', async () => {
    const error = { type: 'error', error: { type: 'not_found_error', message: 'model: nope' } }
    const { fetch } = fakeFetch(() => Response.json(error, { status: 404 }))

    const failure = await failureOf(
      streamEdit(callOf({ models: { ...defaultAssistantSettings.models, anthropic: 'nope' } }, fetch).call)
    )

    expect(failure.code).toBe('provider')
    expect(failure.detail).toBe('model: nope')
  })

  test('fails as a network error when the provider cannot be reached', async () => {
    const fetch = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))

    const failure = await failureOf(
      streamEdit({ ...callOf({}, fetch as unknown as typeof globalThis.fetch).call })
    )

    expect(failure.code).toBe('network')
  }, 15_000)

  test.each([
    ['refusal', 'refused'],
    ['max_tokens', 'truncated'],
  ])('fails when the reply stops on %s', async (stopReason, code) => {
    const { fetch } = fakeFetch(() => anthropicReply(['partial'], stopReason))

    const failure = await failureOf(streamEdit(callOf({}, fetch).call))

    expect(failure.code).toBe(code)
  })
})

describe('streamEdit with an OpenAI-compatible API', () => {
  const openai = {
    provider: 'custom' as const,
    customBaseUrl: 'https://llm.example.test/v1/',
    models: { ...defaultAssistantSettings.models, custom: 'local', mistral: 'mistral-small' },
  }

  test('posts a streamed chat completion with the key as a bearer token', async () => {
    const { fetch, sent } = fakeFetch(() => openaiReply(['Bon', 'jour']))
    const { call, texts } = callOf(openai, fetch)

    await streamEdit(call)

    expect(texts.join('')).toBe('Bonjour')
    expect(sent[0]?.url).toBe('https://llm.example.test/v1/chat/completions')
    expect(sent[0]?.headers.get('authorization')).toBe('Bearer sk-openai-test')
    expect(sent[0]?.body).toEqual({
      model: 'local',
      stream: true,
      messages: [
        { role: 'system', content: 'SYSTEM' },
        { role: 'user', content: 'USER' },
      ],
    })
  })

  test('calls a named provider at its own address, with its own key and model', async () => {
    const { fetch, sent } = fakeFetch(() => openaiReply(['ok']))
    const { call } = callOf({ ...openai, provider: 'mistral' }, fetch)

    await streamEdit(call)

    expect(sent[0]?.url).toBe('https://api.mistral.ai/v1/chat/completions')
    expect(sent[0]?.headers.get('authorization')).toBe('Bearer sk-mistral')
    expect(sent[0]?.body).toMatchObject({ model: 'mistral-small' })
  })

  test('sends no authorization header without a key (a local model)', async () => {
    const { fetch, sent } = fakeFetch(() => openaiReply(['ok']))
    const { call } = callOf(openai, fetch)

    await streamEdit({ ...call, keys: emptyAssistantKeys })

    expect(sent[0]?.headers.has('authorization')).toBe(false)
  })

  test.each([
    [401, 'unauthorized'],
    [429, 'rate_limited'],
    [500, 'provider'],
  ])('fails on status %i as %s', async (status, code) => {
    const { fetch } = fakeFetch(() => Response.json({ error: { message: 'no' } }, { status }))

    const failure = await failureOf(streamEdit(callOf(openai, fetch).call))

    expect(failure.code).toBe(code)
  })

  test('fails as a network error when the address cannot be reached', async () => {
    const fetch = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))

    const failure = await failureOf(
      streamEdit(callOf(openai, fetch as unknown as typeof globalThis.fetch).call)
    )

    expect(failure.code).toBe('network')
  })

  test('fails as a network error when the connection drops while the reply comes in', async () => {
    const encoder = new TextEncoder()
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"par"}}]}\n\n'))
      },
      pull(controller) {
        controller.error(new TypeError('network error'))
      },
    })
    const { fetch } = fakeFetch(
      () => new Response(body, { headers: { 'content-type': 'text/event-stream' } })
    )
    const { call, texts } = callOf(openai, fetch)

    const failure = await failureOf(streamEdit(call))

    expect(texts).toEqual(['par'])
    expect(failure.code).toBe('network')
  })

  test('fails as refused with the whole refusal of the model', async () => {
    const pieces = ['I cannot ', 'help with that.']
    const { fetch } = fakeFetch(() =>
      sse([
        ...pieces.map((refusal) => ({ data: { choices: [{ delta: { refusal }, finish_reason: null }] } })),
        { data: { choices: [{ delta: {}, finish_reason: 'stop' }] } },
        { data: '[DONE]' },
      ])
    )

    const failure = await failureOf(streamEdit(callOf({ provider: 'mistral' }, fetch).call))

    expect(failure).toMatchObject({ code: 'refused', detail: 'I cannot help with that.' })
  })

  test('fails when the reply is cut short', async () => {
    const { fetch } = fakeFetch(() => openaiReply(['partial'], 'length'))

    const failure = await failureOf(streamEdit(callOf(openai, fetch).call))

    expect(failure.code).toBe('truncated')
  })

  test('rejects with the abort error, not a network failure, once aborted', async () => {
    const controller = new AbortController()
    const abort = new DOMException('Aborted', 'AbortError')
    const fetch = vi.fn(() => Promise.reject(abort))
    controller.abort()

    const call = {
      ...callOf(openai, fetch as unknown as typeof globalThis.fetch).call,
      signal: controller.signal,
    }

    await expect(streamEdit(call)).rejects.toBe(abort)
  })
})

describe('the fetch a call goes through', () => {
  /** A call with no `fetch` of its own: the one `streamEdit` picks. */
  function defaultCall(settings: Partial<AssistantSettings>) {
    const { call, texts } = callOf(settings, undefined as unknown as typeof globalThis.fetch)
    return { call: { ...call, fetch: undefined }, texts }
  }

  const custom = {
    provider: 'custom' as const,
    customBaseUrl: 'http://localhost:8080/v1',
    models: { ...defaultAssistantSettings.models, custom: 'm' },
  }

  test("is the browser's on the web", async () => {
    const { fetch, sent } = fakeFetch(() => openaiReply(['web']))
    vi.stubGlobal('fetch', fetch)
    const { call, texts } = defaultCall(custom)

    await streamEdit(call)

    expect(texts.join('')).toBe('web')
    expect(sent[0]?.url).toBe('http://localhost:8080/v1/chat/completions')
    expect(native.nativeProviderFetch).not.toHaveBeenCalled()
  })

  test.each(['desktop', 'mobile'])(
    "is the native side's in the %s app, for an OpenAI-compatible API",
    async (mode) => {
      vi.stubEnv('MODE', mode)
      const browserFetch = vi.fn()
      vi.stubGlobal('fetch', browserFetch)
      const { fetch, sent } = fakeFetch(() => openaiReply(['desk', 'top']))
      native.nativeProviderFetch.mockImplementation(fetch)
      const { call, texts } = defaultCall(custom)

      await streamEdit(call)

      expect(texts.join('')).toBe('desktop')
      expect(sent[0]?.url).toBe('http://localhost:8080/v1/chat/completions')
      expect(sent[0]?.headers.get('authorization')).toBe('Bearer sk-openai-test')
      expect(browserFetch).not.toHaveBeenCalled()
    }
  )

  test("is the native side's in the desktop app for Anthropic, at Anthropic's API", async () => {
    vi.stubEnv('MODE', 'desktop')
    const { fetch, sent } = fakeFetch(() => anthropicReply(['Claude']))
    native.nativeProviderFetch.mockImplementation(fetch)
    const { call, texts } = defaultCall({})

    await streamEdit(call)

    expect(texts.join('')).toBe('Claude')
    expect(sent[0]?.url).toBe('https://api.anthropic.com/v1/messages')
  })

  test('declares the provider base to the native side before the first call', async () => {
    vi.stubEnv('MODE', 'desktop')
    const order: string[] = []
    provider.declareAssistantProvider.mockImplementation(async (base: string) => {
      order.push(`declare ${base}`)
    })
    const { fetch } = fakeFetch(() => openaiReply(['ok']))
    native.nativeProviderFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      order.push('call')
      return fetch(input, init)
    })
    const { call } = defaultCall(custom)

    await streamEdit(call)

    expect(order).toEqual(['declare http://localhost:8080/v1', 'call'])
  })

  test('declares nothing on the web', async () => {
    const { fetch } = fakeFetch(() => openaiReply(['web']))
    vi.stubGlobal('fetch', fetch)
    const { call } = defaultCall(custom)

    await streamEdit(call)

    expect(provider.declareAssistantProvider).not.toHaveBeenCalled()
  })
})
