/**
 * Settings of the inline AI assistant (SPEC §8.7, §9), kept on the device:
 * the calls leave from here with the user's own key, which never reaches
 * our server. Each parser accepts anything stored and falls back to the
 * default.
 */
export const assistantProviders = ['anthropic', 'openai'] as const
export type AssistantProvider = (typeof assistantProviders)[number]

export interface AssistantSettings {
  /** Master switch: off, no AI feature shows anywhere. */
  enabled: boolean
  provider: AssistantProvider
  anthropicModel: string
  /** Base address of an OpenAI-compatible API, up to `/v1`. */
  openaiBaseUrl: string
  openaiModel: string
}

/** One key per provider, so switching back and forth loses nothing. */
export type AssistantKeys = Record<AssistantProvider, string>

export const defaultAssistantSettings: AssistantSettings = {
  enabled: false,
  provider: 'anthropic',
  anthropicModel: 'claude-opus-5-5',
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiModel: '',
}

export const emptyAssistantKeys: AssistantKeys = { anthropic: '', openai: '' }

export const assistantFieldLimits = { model: 200, baseUrl: 500, key: 500 } as const

function parseObject(raw: string | null): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(raw ?? 'null')
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function text(value: unknown, fallback: string, limit: number): string {
  return typeof value === 'string' ? value.slice(0, limit) : fallback
}

export function parseAssistantSettings(raw: string | null): AssistantSettings {
  const value = parseObject(raw)
  const defaults = defaultAssistantSettings
  const limits = assistantFieldLimits
  return {
    enabled: typeof value.enabled === 'boolean' ? value.enabled : defaults.enabled,
    provider: assistantProviders.find((provider) => provider === value.provider) ?? defaults.provider,
    anthropicModel: text(value.anthropicModel, defaults.anthropicModel, limits.model),
    openaiBaseUrl: text(value.openaiBaseUrl, defaults.openaiBaseUrl, limits.baseUrl),
    openaiModel: text(value.openaiModel, defaults.openaiModel, limits.model),
  }
}

export function parseAssistantKeys(raw: string | null): AssistantKeys {
  const value = parseObject(raw)
  return {
    anthropic: text(value.anthropic, '', assistantFieldLimits.key),
    openai: text(value.openai, '', assistantFieldLimits.key),
  }
}

const localHosts = new Set(['localhost', '127.0.0.1', '[::1]'])

export type EndpointError = 'invalid' | 'insecure'

/**
 * What is wrong with the address of an OpenAI-compatible API, or `null`.
 * The key travels with each call: plain HTTP is accepted only for a model
 * served on this very device.
 */
export function endpointError(baseUrl: string): EndpointError | null {
  const url = URL.parse(baseUrl.trim())
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) return 'invalid'
  if (url.protocol === 'http:' && !localHosts.has(url.hostname)) return 'insecure'
  return null
}

/** Address of an endpoint under the base address, whatever its trailing slash. */
export function endpointUrl(baseUrl: string, path: string): string {
  return `${baseUrl.trim().replace(/\/+$/, '')}/${path}`
}

/** The model of the chosen provider. */
export function assistantModel(settings: AssistantSettings): string {
  const model = settings.provider === 'anthropic' ? settings.anthropicModel : settings.openaiModel
  return model.trim()
}

/**
 * Whether the assistant can be offered: switched on, with a model, and with
 * what its provider needs (a key for Anthropic; a valid address for an
 * OpenAI-compatible API, whose key is optional: a local model has none).
 */
export function assistantReady(settings: AssistantSettings, keys: AssistantKeys): boolean {
  if (!settings.enabled || assistantModel(settings) === '') return false
  if (settings.provider === 'anthropic') return keys.anthropic.trim() !== ''
  return endpointError(settings.openaiBaseUrl) === null
}
