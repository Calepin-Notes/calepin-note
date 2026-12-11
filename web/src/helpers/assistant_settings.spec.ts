import { describe, expect, test } from 'vitest'
import {
  assistantBaseUrl,
  assistantKey,
  assistantModel,
  assistantProviders,
  assistantReady,
  defaultAssistantSettings,
  emptyAssistantKeys,
  endpointError,
  endpointUrl,
  parseAssistantKeys,
  parseAssistantSettings,
  providerProfiles,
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
    const raw = JSON.stringify({
      enabled: true,
      provider: 'other',
      models: { anthropic: 42, mistral: 'mistral-small', unknown: 'x' },
    })

    const settings = parseAssistantSettings(raw)

    expect(settings).toEqual({
      ...defaultAssistantSettings,
      enabled: true,
      models: { ...defaultAssistantSettings.models, mistral: 'mistral-small' },
    })
  })

  test('cuts values that are too long', () => {
    const settings = parseAssistantSettings(JSON.stringify({ models: { groq: 'm'.repeat(500) } }))

    expect(settings.models.groq).toHaveLength(200)
  })
})

describe('parseAssistantKeys', () => {
  test('has no key for nothing stored', () => {
    expect(parseAssistantKeys(null)).toEqual(emptyAssistantKeys)
  })

  test('keeps one key per provider and ignores other values', () => {
    expect(parseAssistantKeys(JSON.stringify({ anthropic: 'sk-a', openai: 7, extra: 'x' }))).toEqual({
      ...emptyAssistantKeys,
      anthropic: 'sk-a',
    })
  })
})

describe('providerProfiles', () => {
  const named = assistantProviders.filter((provider) => provider !== 'anthropic' && provider !== 'custom')

  test.each(named)('%s has a valid address of its own', (provider) => {
    expect(endpointError(providerProfiles[provider].baseUrl ?? '')).toBeNull()
  })

  test('only models served on the device, and a custom API, go without a key', () => {
    const keyless = assistantProviders.filter((provider) => !providerProfiles[provider].keyRequired)

    expect(keyless).toEqual(['ollama', 'lmstudio', 'custom'])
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
  const keys = { ...emptyAssistantKeys, anthropic: 'sk' }
  const withModel = (provider: (typeof assistantProviders)[number]) => ({
    ...on,
    provider,
    models: { ...on.models, [provider]: 'some-model' },
  })

  test('is not ready while switched off', () => {
    expect(assistantReady(defaultAssistantSettings, keys)).toBe(false)
  })

  test('needs a key for Anthropic', () => {
    expect(assistantReady(on, emptyAssistantKeys)).toBe(false)
    expect(assistantReady(on, keys)).toBe(true)
  })

  test('needs a model', () => {
    expect(assistantReady({ ...on, models: { ...on.models, anthropic: '  ' } }, keys)).toBe(false)
  })

  test('needs the key of the chosen provider, not of another one', () => {
    expect(assistantReady(withModel('mistral'), keys)).toBe(false)
    expect(assistantReady(withModel('mistral'), { ...keys, mistral: 'sk-m' })).toBe(true)
  })

  test('needs no key for a model served on the device', () => {
    expect(assistantReady(withModel('ollama'), emptyAssistantKeys)).toBe(true)
  })

  test('needs a valid address, but no key, for a custom API', () => {
    const custom = withModel('custom')

    expect(assistantReady(custom, emptyAssistantKeys)).toBe(false)
    expect(
      assistantReady({ ...custom, customBaseUrl: 'https://llm.example.test/v1' }, emptyAssistantKeys)
    ).toBe(true)
    expect(assistantReady({ ...custom, customBaseUrl: 'http://example.test' }, emptyAssistantKeys)).toBe(
      false
    )
  })
})

describe('assistantModel, assistantBaseUrl and assistantKey', () => {
  const settings = {
    ...defaultAssistantSettings,
    models: { ...defaultAssistantSettings.models, groq: ' fast ' },
    customBaseUrl: ' https://llm.example.test/v1 ',
  }

  test('read the model of the chosen provider, trimmed', () => {
    expect(assistantModel(settings)).toBe('claude-opus-5-5')
    expect(assistantModel({ ...settings, provider: 'groq' })).toBe('fast')
  })

  test('read the address of a named provider, the typed one for a custom API, none for Anthropic', () => {
    expect(assistantBaseUrl(settings)).toBe('')
    expect(assistantBaseUrl({ ...settings, provider: 'groq' })).toBe('https://api.groq.com/openai/v1')
    expect(assistantBaseUrl({ ...settings, provider: 'custom' })).toBe('https://llm.example.test/v1')
  })

  test('read the key of the chosen provider, trimmed', () => {
    const keys = { ...emptyAssistantKeys, anthropic: ' a ', groq: 'g' }

    expect(assistantKey(settings, keys)).toBe('a')
    expect(assistantKey({ ...settings, provider: 'groq' }, keys)).toBe('g')
  })
})
