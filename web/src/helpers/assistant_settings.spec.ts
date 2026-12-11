import { describe, expect, test } from 'vitest'
import {
  assistantModel,
  assistantReady,
  defaultAssistantSettings,
  emptyAssistantKeys,
  endpointError,
  endpointUrl,
  parseAssistantKeys,
  parseAssistantSettings,
} from './assistant_settings'

describe('parseAssistantSettings', () => {
  test('falls back to the defaults, switched off, for nothing stored', () => {
    expect(parseAssistantSettings(null)).toEqual(defaultAssistantSettings)
    expect(defaultAssistantSettings.enabled).toBe(false)
  })

  test('falls back to the defaults for broken JSON', () => {
    expect(parseAssistantSettings('{oops')).toEqual(defaultAssistantSettings)
  })

  test('keeps valid values and replaces invalid ones', () => {
    const raw = JSON.stringify({ enabled: true, provider: 'other', anthropicModel: 42, openaiModel: 'local' })

    const settings = parseAssistantSettings(raw)

    expect(settings).toEqual({ ...defaultAssistantSettings, enabled: true, openaiModel: 'local' })
  })

  test('cuts values that are too long', () => {
    const settings = parseAssistantSettings(JSON.stringify({ openaiModel: 'm'.repeat(500) }))

    expect(settings.openaiModel).toHaveLength(200)
  })
})

describe('parseAssistantKeys', () => {
  test('has no key for nothing stored', () => {
    expect(parseAssistantKeys(null)).toEqual(emptyAssistantKeys)
  })

  test('keeps one key per provider and ignores other values', () => {
    expect(parseAssistantKeys(JSON.stringify({ anthropic: 'sk-a', openai: 7, extra: 'x' }))).toEqual({
      anthropic: 'sk-a',
      openai: '',
    })
  })
})

describe('endpointError', () => {
  test.each(['https://api.openai.com/v1', 'http://localhost:11434/v1', 'http://127.0.0.1:1234/v1'])(
    'accepts %s',
    (url) => {
      expect(endpointError(url)).toBeNull()
    }
  )

  test.each(['', 'not a url', 'ftp://example.test/v1'])('rejects %s as invalid', (url) => {
    expect(endpointError(url)).toBe('invalid')
  })

  test('rejects plain HTTP to another machine', () => {
    expect(endpointError('http://example.test/v1')).toBe('insecure')
  })
})

describe('endpointUrl', () => {
  test('joins the path whatever the trailing slashes', () => {
    expect(endpointUrl('https://example.test/v1', 'chat/completions')).toBe(
      'https://example.test/v1/chat/completions'
    )
    expect(endpointUrl(' https://example.test/v1// ', 'chat/completions')).toBe(
      'https://example.test/v1/chat/completions'
    )
  })
})

describe('assistantReady', () => {
  const on = { ...defaultAssistantSettings, enabled: true }

  test('is not ready while switched off', () => {
    expect(assistantReady(defaultAssistantSettings, { anthropic: 'sk', openai: '' })).toBe(false)
  })

  test('needs a key for Anthropic', () => {
    expect(assistantReady(on, emptyAssistantKeys)).toBe(false)
    expect(assistantReady(on, { anthropic: 'sk', openai: '' })).toBe(true)
  })

  test('needs a model', () => {
    expect(assistantReady({ ...on, anthropicModel: '  ' }, { anthropic: 'sk', openai: '' })).toBe(false)
  })

  test('needs a model and a valid address, but no key, for an OpenAI-compatible API', () => {
    const openai = { ...on, provider: 'openai' as const }

    expect(assistantReady(openai, emptyAssistantKeys)).toBe(false)
    expect(assistantReady({ ...openai, openaiModel: 'local' }, emptyAssistantKeys)).toBe(true)
    expect(
      assistantReady(
        { ...openai, openaiModel: 'local', openaiBaseUrl: 'http://example.test' },
        emptyAssistantKeys
      )
    ).toBe(false)
  })
})

describe('assistantModel', () => {
  test('reads the model of the chosen provider, trimmed', () => {
    const settings = { ...defaultAssistantSettings, openaiModel: ' local ' }

    expect(assistantModel(settings)).toBe('claude-opus-5-5')
    expect(assistantModel({ ...settings, provider: 'openai' })).toBe('local')
  })
})
