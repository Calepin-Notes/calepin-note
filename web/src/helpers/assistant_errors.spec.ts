import { describe, expect, test } from 'vitest'
import {
  AssistantError,
  failureOf,
  assistantErrorKey,
  openaiErrorMessage,
  openaiFailure,
  openaiStreamEvent,
  statusFailure,
} from './assistant_errors'

describe('statusFailure', () => {
  test.each([
    [401, 'unauthorized'],
    [403, 'unauthorized'],
    [429, 'rate_limited'],
    [500, 'provider'],
    [400, 'provider'],
  ])('maps status %i to %s', (status, code) => {
    expect(statusFailure(status).code).toBe(code)
  })

  test('keeps what the provider said, cut to a short text', () => {
    const failure = statusFailure(400, 'x'.repeat(1000))

    expect(failure.detail).toHaveLength(300)
  })

  test('keeps what the provider said on a 403, which is not always a bad key', () => {
    const failure = statusFailure(403, 'model not available in your region')

    expect(failure.code).toBe('unauthorized')
    expect(failure.detail).toBe('model not available in your region')
  })

  test('does not repeat the provider text for a refused key', () => {
    expect(statusFailure(401, 'invalid x-api-key').detail).toBe('')
  })
})

describe('openaiErrorMessage', () => {
  test('reads the message of an error object or a plain string', () => {
    expect(openaiErrorMessage({ error: { message: 'model not found' } })).toBe('model not found')
    expect(openaiErrorMessage({ error: 'boom' })).toBe('boom')
  })

  test('is empty for anything else', () => {
    expect(openaiErrorMessage(null)).toBe('')
    expect(openaiErrorMessage('text')).toBe('')
    expect(openaiErrorMessage({ error: { code: 3 } })).toBe('')
    expect(openaiErrorMessage({})).toBe('')
  })
})

describe('openaiFailure', () => {
  test('reads the status and the message of the answer', async () => {
    const response = Response.json({ error: { message: 'model not found' } }, { status: 404 })

    const failure = await openaiFailure(response)

    expect(failure).toBeInstanceOf(AssistantError)
    expect(failure.code).toBe('provider')
    expect(failure.detail).toBe('model not found')
  })

  test('copes with an answer that is not JSON', async () => {
    const failure = await openaiFailure(new Response('<html>', { status: 502 }))

    expect(failure.code).toBe('provider')
    expect(failure.detail).toBe('')
  })
})

describe('openaiStreamEvent', () => {
  test('reads the text of the first choice', () => {
    const data = JSON.stringify({ choices: [{ delta: { content: 'Hello' }, finish_reason: null }] })

    expect(openaiStreamEvent(data)).toEqual({ text: 'Hello', refusal: '', failure: null })
  })

  test('carries nothing for the end marker, a role-only delta or an unknown payload', () => {
    const nothing = { text: '', refusal: '', failure: null }

    expect(openaiStreamEvent('[DONE]')).toEqual(nothing)
    expect(openaiStreamEvent(JSON.stringify({ choices: [{ delta: { role: 'assistant' } }] }))).toEqual(
      nothing
    )
    expect(openaiStreamEvent(JSON.stringify({ choices: [] }))).toEqual(nothing)
    expect(openaiStreamEvent(JSON.stringify({ usage: {} }))).toEqual(nothing)
  })

  test('carries the words of a refusal apart from the text', () => {
    const data = JSON.stringify({ choices: [{ delta: { refusal: 'I cannot' }, finish_reason: null }] })

    expect(openaiStreamEvent(data)).toEqual({ text: '', refusal: 'I cannot', failure: null })
  })

  test('ends normally on a stop', () => {
    const data = JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })

    expect(openaiStreamEvent(data).failure).toBeNull()
  })

  test.each([
    ['length', 'truncated'],
    ['content_filter', 'refused'],
  ])('fails on finish reason %s', (reason, code) => {
    const data = JSON.stringify({ choices: [{ delta: {}, finish_reason: reason }] })

    expect(openaiStreamEvent(data).failure?.code).toBe(code)
  })

  test('fails on an error sent mid-stream', () => {
    const failure = openaiStreamEvent(JSON.stringify({ error: { message: 'overloaded' } })).failure

    expect(failure?.code).toBe('provider')
    expect(failure?.detail).toBe('overloaded')
  })
})

describe('failureOf', () => {
  test('keeps the code and the detail of an assistant error', () => {
    expect(failureOf(new AssistantError('refused', 'No.'))).toEqual({ code: 'refused', detail: 'No.' })
  })

  test('shows any other error as a provider error, without its text', () => {
    expect(failureOf(new TypeError('x is undefined'))).toEqual({ code: 'provider', detail: '' })
  })
})

describe('assistantErrorKey', () => {
  test('names the message of each failure by its code', () => {
    expect(assistantErrorKey('unauthorized', false)).toBe('unauthorized')
    expect(assistantErrorKey('unauthorized', true)).toBe('unauthorized')
    expect(assistantErrorKey('network', false)).toBe('network')
  })

  test('gives the desktop app its own network message', () => {
    expect(assistantErrorKey('network', true)).toBe('networkDesktop')
  })
})
