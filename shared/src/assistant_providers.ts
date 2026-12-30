/**
 * Where the inline AI assistant (SPEC §8.7) sends its calls, straight from
 * the browser with the user's own key. One list for the web app's settings
 * and for the Content-Security-Policy that has to let these calls through.
 */

/** Every provider the assistant offers; `custom` is any other OpenAI-compatible service. */
export const assistantProviders = [
  'anthropic',
  'openai',
  'mistral',
  'gemini',
  'openrouter',
  'groq',
  'deepseek',
  'xai',
  'ollama',
  'lmstudio',
  'custom',
] as const
export type AssistantProvider = (typeof assistantProviders)[number]

/** Longest model identifier, in characters. */
export const assistantModelMaxLength = 200
/** Longest address of a `custom` service, in characters. */
export const assistantBaseUrlMaxLength = 500

/**
 * Settings of the assistant that follow the account (SPEC §9). Never a
 * key: the keys and the master switch stay on each device.
 */
export interface AssistantAccountSettings {
  provider: AssistantProvider
  /** Models typed by the user; a provider left out uses the default one. */
  models: Partial<Record<AssistantProvider, string>>
  /** Address of the `custom` service; each device confirms one changed elsewhere before using it. */
  customBaseUrl?: string
}

/** Anthropic's API (its own format, through its SDK): its calls go nowhere else. */
export const anthropicBaseUrl = 'https://api.anthropic.com'

/**
 * Base address of each provider offered by name that speaks the OpenAI chat
 * completions format, up to `/v1`. Ollama and LM Studio run on the device.
 */
export const openAiCompatibleBaseUrls = {
  openai: 'https://api.openai.com/v1',
  mistral: 'https://api.mistral.ai/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
  openrouter: 'https://openrouter.ai/api/v1',
  groq: 'https://api.groq.com/openai/v1',
  deepseek: 'https://api.deepseek.com/v1',
  xai: 'https://api.x.ai/v1',
  ollama: 'http://localhost:11434/v1',
  lmstudio: 'http://localhost:1234/v1',
} as const
