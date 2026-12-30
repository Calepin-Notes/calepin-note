import type { AssistantProvider } from './assistant_settings'

function idOf(model: unknown): string {
  if (typeof model !== 'object' || model === null) return ''
  const { id } = model as Record<string, unknown>
  return typeof id === 'string' ? id.trim() : ''
}

/**
 * The model identifiers of an OpenAI-style list (`{ data: [{ id }] }`),
 * each once, in alphabetical order; `null` when the answer is not a list.
 */
export function openaiModelIds(body: unknown, provider: AssistantProvider): string[] | null {
  const data = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).data : null
  if (!Array.isArray(data)) return null
  // Gemini may name its models by resource (`models/gemini-…`): its documentation calls them without it.
  const ids = data.map(idOf).map((id) => (provider === 'gemini' ? id.replace(/^models\//, '') : id))
  return [...new Set(ids.filter((id) => id !== ''))].sort((a, b) => a.localeCompare(b))
}
