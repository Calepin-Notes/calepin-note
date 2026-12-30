/**
 * Where the inline AI assistant (SPEC §8.7) sends its calls, straight from
 * the browser with the user's own key. One list for the web app's settings
 * and for the Content-Security-Policy that has to let these calls through.
 */

/** Every provider the assistant offers; `custom` is any other OpenAI-compatible service. */
export const assistantProviders = [
  "anthropic",
  "openai",
  "mistral",
  "gemini",
  "openrouter",
  "groq",
  "deepseek",
  "xai",
  "ollama",
  "lmstudio",
  "custom",
] as const;
export type AssistantProvider = (typeof assistantProviders)[number];

/** Longest model identifier, in characters. */
export const assistantModelMaxLength = 200;
/** Longest address of a `custom` service, in characters. */
export const assistantBaseUrlMaxLength = 500;

/**
 * Settings of the assistant that follow the account (SPEC §9). Never a
 * key: the keys and the master switch stay on each device. A field left out
 * was never chosen on the account: each device uses its own. The same shape
 * carries a change, with only the fields it touches.
 */
export interface AssistantAccountSettings {
  provider?: AssistantProvider;
  /** Models typed by the user, by provider. */
  models?: Partial<Record<AssistantProvider, string>>;
  /**
   * Address of the `custom` service; each device confirms one changed
   * elsewhere before using it. Empty: the address typed last stays on its
   * device (not valid yet, or it could hold a secret).
   */
  customBaseUrl?: string;
}

/** The settings once `change` is recorded: only its fields are replaced, model by model. */
export function mergeAssistantSettings(
  current: AssistantAccountSettings | null | undefined,
  change: AssistantAccountSettings,
): AssistantAccountSettings {
  const models = { ...current?.models, ...change.models };
  return {
    ...current,
    ...change,
    ...(Object.keys(models).length > 0 ? { models } : {}),
  };
}

/** Anthropic's API (its own format, through its SDK): its calls go nowhere else. */
export const anthropicBaseUrl = "https://api.anthropic.com";

/**
 * Base address of each provider offered by name that speaks the OpenAI chat
 * completions format, up to `/v1`. Ollama and LM Studio run on the device.
 */
export const openAiCompatibleBaseUrls = {
  openai: "https://api.openai.com/v1",
  mistral: "https://api.mistral.ai/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  openrouter: "https://openrouter.ai/api/v1",
  groq: "https://api.groq.com/openai/v1",
  deepseek: "https://api.deepseek.com/v1",
  xai: "https://api.x.ai/v1",
  ollama: "http://localhost:11434/v1",
  lmstudio: "http://localhost:1234/v1",
} as const;
