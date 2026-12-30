import {
  anthropicBaseUrl,
  assistantBaseUrlMaxLength,
  assistantModelMaxLength,
  assistantProviders,
  openAiCompatibleBaseUrls,
  type AssistantAccountSettings,
  type AssistantProvider,
} from '@calepin/shared'

/**
 * Settings of the inline AI assistant (SPEC §8.7, §9). The provider, the
 * models and the address of a custom service follow the account; the master switch and the keys stay on the
 * device: the calls leave from here with the user's own key, which never
 * reaches our server. Each parser accepts anything stored and falls back to
 * the default.
 */
export { assistantProviders, type AssistantProvider }

export interface ProviderProfile {
  /**
   * Base address of the provider's OpenAI-compatible API. `null`: Anthropic
   * (its own API, through its SDK) and `custom` (address typed by the user).
   */
  baseUrl: string | null
  /** `false` for a model served on the device, or an address we know nothing of. */
  keyRequired: boolean
}

/**
 * The providers offered by name. All but Anthropic speak the OpenAI chat
 * completions format; `custom` reaches any other service that does.
 */
export const providerProfiles: Record<AssistantProvider, ProviderProfile> = {
  anthropic: { baseUrl: null, keyRequired: true },
  openai: { baseUrl: openAiCompatibleBaseUrls.openai, keyRequired: true },
  mistral: { baseUrl: openAiCompatibleBaseUrls.mistral, keyRequired: true },
  gemini: { baseUrl: openAiCompatibleBaseUrls.gemini, keyRequired: true },
  openrouter: { baseUrl: openAiCompatibleBaseUrls.openrouter, keyRequired: true },
  groq: { baseUrl: openAiCompatibleBaseUrls.groq, keyRequired: true },
  deepseek: { baseUrl: openAiCompatibleBaseUrls.deepseek, keyRequired: true },
  xai: { baseUrl: openAiCompatibleBaseUrls.xai, keyRequired: true },
  ollama: { baseUrl: openAiCompatibleBaseUrls.ollama, keyRequired: false },
  lmstudio: { baseUrl: openAiCompatibleBaseUrls.lmstudio, keyRequired: false },
  custom: { baseUrl: null, keyRequired: false },
}

/** One value per provider, so switching back and forth loses nothing. */
export type PerProvider = Record<AssistantProvider, string>
export type AssistantKeys = PerProvider

export interface AssistantSettings {
  /** Master switch: off, no AI feature shows anywhere. */
  enabled: boolean
  provider: AssistantProvider
  /** Model identifier, as each provider names it. */
  models: PerProvider
  /** Base address of the `custom` provider's API, up to `/v1`. */
  customBaseUrl: string
}

function perProvider(value: (provider: AssistantProvider) => string): PerProvider {
  return Object.fromEntries(assistantProviders.map((provider) => [provider, value(provider)])) as PerProvider
}

const defaultModels: Partial<PerProvider> = { anthropic: 'claude-opus-5-5' }

export const defaultAssistantSettings: AssistantSettings = {
  enabled: false,
  provider: 'anthropic',
  models: perProvider((provider) => defaultModels[provider] ?? ''),
  customBaseUrl: '',
}

export const emptyAssistantKeys: AssistantKeys = perProvider(() => '')

export const assistantFieldLimits = {
  model: assistantModelMaxLength,
  baseUrl: assistantBaseUrlMaxLength,
  key: 500,
} as const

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

function parsePerProvider(raw: unknown, fallback: PerProvider, limit: number): PerProvider {
  const value = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  return perProvider((provider) => text(value[provider], fallback[provider], limit))
}

export function parseAssistantSettings(raw: string | null): AssistantSettings {
  const value = parseObject(raw)
  const defaults = defaultAssistantSettings
  const limits = assistantFieldLimits
  return {
    enabled: typeof value.enabled === 'boolean' ? value.enabled : defaults.enabled,
    provider: assistantProviders.find((provider) => provider === value.provider) ?? defaults.provider,
    models: parsePerProvider(value.models, defaults.models, limits.model),
    customBaseUrl: text(value.customBaseUrl, defaults.customBaseUrl, limits.baseUrl),
  }
}

/** The settings that follow the account: never a key. Models left at their default are not sent. */
export function accountPartOf(settings: AssistantSettings): AssistantAccountSettings {
  const typed = assistantProviders.filter(
    (provider) => settings.models[provider] !== defaultAssistantSettings.models[provider]
  )
  const address = settings.customBaseUrl.trim()
  return {
    provider: settings.provider,
    models: Object.fromEntries(typed.map((provider) => [provider, settings.models[provider]])),
    ...(isShareableAddress(address) ? { customBaseUrl: address } : {}),
  }
}

/**
 * Whether the address of a custom service may leave the device: a valid
 * one, without a user, a password or a query, where a key could hide.
 */
function isShareableAddress(address: string): boolean {
  const url = parseUrl(address)
  if (!url || endpointError(address)) return false
  return url.username === '' && url.password === '' && url.search === '' && url.hash === ''
}

/**
 * The account's address of a custom service when this device has not
 * confirmed it: it was changed on another device. Neither the key, shared
 * by every custom address, nor a note may go there before the user agrees
 * (SPEC §9). `null` when there is nothing to confirm.
 */
export function addressToConfirm(
  device: AssistantSettings,
  account: AssistantAccountSettings | null | undefined
): string | null {
  if (account?.provider !== 'custom' || !account.customBaseUrl) return null
  return account.customBaseUrl === device.customBaseUrl.trim() ? null : account.customBaseUrl
}

/** The settings of the account over those of the device; the device's alone while the account has none. */
export function withAccountSettings(
  device: AssistantSettings,
  account: AssistantAccountSettings | null | undefined
): AssistantSettings {
  if (!account) return device
  return {
    ...device,
    provider: account.provider,
    models: { ...defaultAssistantSettings.models, ...account.models },
    // Typed here: kept as typed, spaces included.
    customBaseUrl:
      account.customBaseUrl && account.customBaseUrl !== device.customBaseUrl.trim()
        ? account.customBaseUrl
        : device.customBaseUrl,
  }
}

/** Account settings read from the device's storage; `null` for anything else. */
export function parseAccountAssistantSettings(value: unknown): AssistantAccountSettings | null {
  const provider = (value as { provider?: unknown } | null | undefined)?.provider
  if (!assistantProviders.some((name) => name === provider)) return null
  return accountPartOf(parseAssistantSettings(JSON.stringify(value)))
}

export function sameAccountSettings(
  left: AssistantAccountSettings | null | undefined,
  right: AssistantAccountSettings | null | undefined
): boolean {
  if (!left || !right) return !left && !right
  return (
    left.provider === right.provider &&
    left.customBaseUrl === right.customBaseUrl &&
    assistantProviders.every((provider) => left.models[provider] === right.models[provider])
  )
}

export function parseAssistantKeys(raw: string | null): AssistantKeys {
  return parsePerProvider(parseObject(raw), emptyAssistantKeys, assistantFieldLimits.key)
}

/** Hosts plain HTTP may reach; mirrored by `LOCAL_HOSTS` in desktop/src-tauri/src/provider_api.rs. */
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]'])

/** `URL.parse` is too recent for the browsers we still serve. */
function parseUrl(value: string): URL | null {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

export type EndpointError = 'invalid' | 'insecure'

/**
 * What is wrong with the address of a `custom` API, or `null`.
 * The key travels with each call: plain HTTP is accepted only for a model
 * served on this very device.
 */
export function endpointError(baseUrl: string): EndpointError | null {
  const url = parseUrl(baseUrl.trim())
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) return 'invalid'
  if (url.protocol === 'http:' && !localHosts.has(url.hostname)) return 'insecure'
  return null
}

/** Address of an endpoint under the base address, whatever its trailing slash. */
export function endpointUrl(baseUrl: string, path: string): string {
  return `${baseUrl.trim().replace(/\/+$/, '')}/${path}`
}

// The providers' addresses live in @calepin/shared, next to the CSP that lets them through.
export { anthropicBaseUrl }

/** Base address every call of the chosen provider goes under. */
export function providerBaseUrl(settings: AssistantSettings): string {
  return settings.provider === 'anthropic' ? anthropicBaseUrl : assistantBaseUrl(settings)
}

/**
 * `send`, restricted to the addresses under `baseUrl` (same origin, path
 * below it): any other fails as a network error would, before anything is
 * sent. The desktop app's native calls ignore CORS, so they are held to the
 * configured provider here.
 */
export function withinBase(baseUrl: string, send: typeof globalThis.fetch): typeof globalThis.fetch {
  const root = parseUrl(endpointUrl(baseUrl, ''))
  return (input, init) => {
    const url = parseUrl(input instanceof Request ? input.url : String(input))
    const inside =
      root !== null && url !== null && url.origin === root.origin && url.pathname.startsWith(root.pathname)
    if (!inside) return Promise.reject(new TypeError('Address outside the configured AI provider'))
    return send(input, init)
  }
}

/** The model of the chosen provider. */
export function assistantModel(settings: AssistantSettings): string {
  return settings.models[settings.provider].trim()
}

/** Base address of the chosen provider's OpenAI-compatible API ('' for Anthropic). */
export function assistantBaseUrl(settings: AssistantSettings): string {
  if (settings.provider === 'custom') return settings.customBaseUrl.trim()
  return providerProfiles[settings.provider].baseUrl ?? ''
}

/** The key of the chosen provider. */
export function assistantKey(settings: AssistantSettings, keys: AssistantKeys): string {
  return keys[settings.provider].trim()
}

/**
 * Whether the assistant can be offered: switched on, with a model, and with
 * what its provider needs: a key where one is required, a valid address for
 * a `custom` API (whose key is optional: a local model has none).
 */
export function assistantReady(settings: AssistantSettings, keys: AssistantKeys): boolean {
  if (!settings.enabled || assistantModel(settings) === '') return false
  if (providerProfiles[settings.provider].keyRequired && assistantKey(settings, keys) === '') return false
  return settings.provider !== 'custom' || endpointError(settings.customBaseUrl) === null
}
