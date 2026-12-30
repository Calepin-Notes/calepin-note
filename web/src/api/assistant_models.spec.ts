import { expect, test, vi } from 'vitest'
import { AssistantError } from '@/helpers/assistant_errors'
import {
  defaultAssistantSettings,
  emptyAssistantKeys,
  type AssistantSettings,
} from '@/helpers/assistant_settings'
import { listModels, testKey } from './assistant_models'
import type { ProviderAccess } from './assistant_provider'

/** Asks as the configured provider, whose answers are `respond`'s: nothing leaves on the network. */
function accessTo(
  settings: Partial<AssistantSettings>,
  respond: (url: URL) => Response | Promise<Response>,
  signal = new AbortController().signal
) {
  const sent: Request[] = []
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    sent.push(request)
    return respond(new URL(request.url))
  })
  const access: ProviderAccess = {
    settings: { ...defaultAssistantSettings, enabled: true, ...settings },
    keys: { ...emptyAssistantKeys, anthropic: 'sk-ant', mistral: 'sk-mistral', openrouter: 'sk-or' },
    signal,
    fetch: fetch as unknown as typeof globalThis.fetch,
  }
  return { access, sent }
}

const failureOf = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => error
  )

const page = (ids: string[], hasMore: boolean) =>
  Response.json({
    data: ids.map((id) => ({ id, type: 'model', display_name: id })),
    first_id: ids[0],
    last_id: ids.at(-1),
    has_more: hasMore,
  })

test('lists every page of the models of Anthropic, in its order', async () => {
  const { access, sent } = accessTo({}, (url) =>
    url.searchParams.has('after_id') ? page(['a'], false) : page(['c', 'b'], true)
  )

  expect(await listModels(access)).toEqual(['c', 'b', 'a'])
  expect(sent).toHaveLength(2)
  expect(sent[0]?.url).toContain('https://api.anthropic.com/v1/models')
  expect(sent[0]?.headers.get('authorization')).toBe('Bearer sk-ant')
})

test('a key refused by Anthropic is unauthorized', async () => {
  const error = { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }
  const { access } = accessTo({}, () => Response.json(error, { status: 401 }))

  expect(await failureOf(testKey(access))).toMatchObject({ code: 'unauthorized' })
})

test('a rate limit of Anthropic is told at once, without a retry', async () => {
  const error = { type: 'error', error: { type: 'rate_limit_error', message: 'slow down' } }
  const { access, sent } = accessTo({}, () =>
    Response.json(error, { status: 429, headers: { 'retry-after': '30' } })
  )

  expect(await failureOf(testKey(access))).toMatchObject({ code: 'rate_limited' })
  expect(sent).toHaveLength(1)
})

test('lists the models of an OpenAI-compatible provider at its own address', async () => {
  const { access, sent } = accessTo({ provider: 'mistral' }, () => Response.json({ data: [{ id: 'm1' }] }))

  expect(await listModels(access)).toEqual(['m1'])
  expect(sent[0]?.method).toBe('GET')
  expect(sent[0]?.url).toBe('https://api.mistral.ai/v1/models')
  expect(sent[0]?.headers.get('authorization')).toBe('Bearer sk-mistral')
})

test('sends no authorization to a local model, which has no key', async () => {
  const { access, sent } = accessTo({ provider: 'ollama' }, () => Response.json({ data: [] }))

  expect(await listModels(access)).toEqual([])
  expect(sent[0]?.headers.has('authorization')).toBe(false)
})

test('an answer that is no list of models is a provider error', async () => {
  const { access } = accessTo({ provider: 'mistral' }, () => new Response('<html>'))

  const failure = await failureOf(listModels(access))

  expect(failure).toBeInstanceOf(AssistantError)
  expect(failure).toMatchObject({ code: 'provider' })
})

test('a provider out of reach is a network error', async () => {
  const { access } = accessTo({ provider: 'mistral' }, () => Promise.reject(new TypeError('Failed to fetch')))

  expect(await failureOf(listModels(access))).toMatchObject({ code: 'network' })
})

test('tests a key by listing the models, except at OpenRouter, whose list is public', async () => {
  const mistral = accessTo({ provider: 'mistral' }, () => Response.json({ data: [] }))
  const openrouter = accessTo({ provider: 'openrouter' }, () => Response.json({ data: {} }))

  await testKey(mistral.access)
  await testKey(openrouter.access)

  expect(mistral.sent[0]?.url).toBe('https://api.mistral.ai/v1/models')
  expect(openrouter.sent[0]?.url).toBe('https://openrouter.ai/api/v1/key')
  expect(openrouter.sent[0]?.headers.get('authorization')).toBe('Bearer sk-or')
})
