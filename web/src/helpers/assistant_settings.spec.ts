import { describe, expect, test, vi } from 'vitest'
import {
  accountPartOf,
  addressToConfirm,
  anthropicBaseUrl,
  assistantBaseUrl,
  assistantKey,
  assistantModel,
  assistantProviders,
  assistantReady,
  defaultAssistantSettings,
  emptyAssistantKeys,
  endpointError,
  endpointUrl,
  missingFromAccount,
  parseAccountAssistantSettings,
  parseAssistantKeys,
  parseAssistantSettings,
  providerBaseUrl,
  providerProfiles,
  sameAccountSettings,
  withAccountSettings,
  withinBase,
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

describe('settings of the account', () => {
  const device = {
    ...defaultAssistantSettings,
    enabled: true,
    provider: 'mistral' as const,
    models: { ...defaultAssistantSettings.models, mistral: 'mistral-small', openai: '' },
    customBaseUrl: 'https://llm.example.test/v1',
  }

  test('are the provider, the models typed and the custom address, nothing else', () => {
    expect(accountPartOf(device)).toEqual({
      provider: 'mistral',
      models: { mistral: 'mistral-small', ...(defaultAssistantSettings.models.openai && { openai: '' }) },
      customBaseUrl: device.customBaseUrl,
    })
  })

  test.each([
    '',
    'nonsense',
    'http://example.test/v1',
    'https://user:secret@example.test/v1',
    'https://example.test/v1?api_key=secret',
    'https://example.test/v1#secret',
  ])('leave out an address that is not valid or may hold a secret: %s', (customBaseUrl) => {
    expect(accountPartOf({ ...device, customBaseUrl })).not.toHaveProperty('customBaseUrl')
  })

  test('ask to confirm the address of the account when it is not the one of this device', () => {
    const account = { provider: 'custom' as const, models: {}, customBaseUrl: 'https://new.example.test/v1' }

    expect(addressToConfirm(device, account)).toBe('https://new.example.test/v1')
    expect(withAccountSettings(device, account).customBaseUrl).toBe('https://new.example.test/v1')
    expect(addressToConfirm(device, { ...account, customBaseUrl: device.customBaseUrl })).toBeNull()
    expect(addressToConfirm(device, { provider: 'custom', models: {} })).toBeNull()
    expect(addressToConfirm(device, { ...account, provider: 'groq' })).toBeNull()
    expect(addressToConfirm(device, null)).toBeNull()
  })

  test('replace those of the device, whose switch, address and other models stay', () => {
    const settings = withAccountSettings(device, { provider: 'groq', models: { groq: 'llama' } })

    expect(settings).toEqual({
      enabled: true,
      provider: 'groq',
      models: { ...device.models, groq: 'llama' },
      customBaseUrl: device.customBaseUrl,
    })
  })

  test.each([null, undefined])('leave the device alone while the account has none (%s)', (account) => {
    expect(withAccountSettings(device, account)).toEqual(device)
  })

  test('count the default provider only once the assistant was switched on', () => {
    expect(accountPartOf(defaultAssistantSettings)).toEqual({})
    expect(accountPartOf({ ...defaultAssistantSettings, enabled: true })).toEqual({ provider: 'anthropic' })
  })

  test('are completed by what the account never got', () => {
    const own = {
      provider: 'mistral' as const,
      models: { mistral: 'a', groq: 'b' },
      customBaseUrl: 'https://a.test',
    }

    expect(missingFromAccount(null, own)).toEqual(own)
    expect(missingFromAccount({ provider: 'groq', models: { groq: '' } }, own)).toEqual({
      models: { mistral: 'a' },
      customBaseUrl: 'https://a.test',
    })
    expect(missingFromAccount({ customBaseUrl: '' }, { customBaseUrl: 'https://a.test' })).toBeNull()
    expect(missingFromAccount(own, own)).toBeNull()
    expect(missingFromAccount(null, {})).toBeNull()
  })

  test('survive a round trip through the account', () => {
    expect(withAccountSettings(device, accountPartOf(device))).toEqual(device)
  })

  test.each([undefined, null, 'x', {}, { provider: 'other', models: {} }])(
    'are none for an invalid value (%j)',
    (value) => {
      expect(parseAccountAssistantSettings(value)).toBeNull()
    }
  )

  test('keep only the known fields of a stored value', () => {
    const value = { provider: 'groq', models: { groq: 'llama', x: 'y' }, key: 'sk', enabled: true }

    expect(parseAccountAssistantSettings(value)).toEqual({ provider: 'groq', models: { groq: 'llama' } })
  })

  test('are compared by value', () => {
    const settings = { provider: 'groq' as const, models: { groq: 'a', openai: 'b' } }

    expect(sameAccountSettings(settings, { provider: 'groq', models: { openai: 'b', groq: 'a' } })).toBe(true)
    expect(sameAccountSettings(settings, { ...settings, models: { groq: 'a' } })).toBe(false)
    expect(sameAccountSettings(settings, { ...settings, provider: 'openai' })).toBe(false)
    expect(sameAccountSettings(settings, { ...settings, customBaseUrl: 'https://a.test' })).toBe(false)
    expect(sameAccountSettings(settings, null)).toBe(false)
    expect(sameAccountSettings(undefined, null)).toBe(true)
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

describe('providerBaseUrl', () => {
  test("is Anthropic's API for Anthropic", () => {
    expect(providerBaseUrl(defaultAssistantSettings)).toBe(anthropicBaseUrl)
  })

  test('is the address of a named provider, or the typed one of a custom API', () => {
    expect(providerBaseUrl({ ...defaultAssistantSettings, provider: 'groq' })).toBe(
      'https://api.groq.com/openai/v1'
    )
    expect(
      providerBaseUrl({
        ...defaultAssistantSettings,
        provider: 'custom',
        customBaseUrl: ' https://llm.example.test/v1 ',
      })
    ).toBe('https://llm.example.test/v1')
  })
})

describe('withinBase', () => {
  const ok = () => Promise.resolve(new Response('ok'))

  test('sends a call under the base address, with its init', async () => {
    const send = vi.fn(ok)
    const init = { method: 'POST', body: '{}' }

    await withinBase('https://llm.example.test/v1/', send)(
      'https://llm.example.test/v1/chat/completions',
      init
    )

    expect(send).toHaveBeenCalledWith('https://llm.example.test/v1/chat/completions', init)
  })

  test('accepts a URL object or a Request', async () => {
    const send = vi.fn(ok)
    const restricted = withinBase(anthropicBaseUrl, send)

    await restricted(new URL('https://api.anthropic.com/v1/messages'))
    await restricted(new Request('https://api.anthropic.com/v1/models'))

    expect(send).toHaveBeenCalledTimes(2)
  })

  test.each([
    'https://elsewhere.example.test/v1/chat/completions',
    'http://llm.example.test/v1/chat/completions',
    'https://llm.example.test:8443/v1/chat/completions',
    'https://llm.example.test/v2/chat/completions',
    'https://llm.example.test/v1x/chat/completions',
    'not a url',
  ])('refuses %s as a network error, sending nothing', async (url) => {
    const send = vi.fn(ok)

    await expect(withinBase('https://llm.example.test/v1', send)(url)).rejects.toBeInstanceOf(TypeError)
    expect(send).not.toHaveBeenCalled()
  })

  test('refuses everything when the base address is not one', async () => {
    const send = vi.fn(ok)

    await expect(withinBase('', send)('https://api.openai.com/v1/chat/completions')).rejects.toBeInstanceOf(
      TypeError
    )
    expect(send).not.toHaveBeenCalled()
  })
})
