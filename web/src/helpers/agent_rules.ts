import { isLocale, type Locale } from '@calepin/shared'

/**
 * What the user last chose for the rule of a project (Settings › AI and
 * agents), remembered per account on this device; `null`: nothing chosen
 * yet, the section falls back (first notebook, interface language).
 */
export interface AgentRulesChoice {
  notebookId: string | null
  locale: Locale | null
}

/** Reads a stored choice; anything unexpected counts as not chosen. */
export function parseAgentRulesChoice(raw: string | null): AgentRulesChoice {
  let value: unknown = null
  try {
    value = raw === null ? null : JSON.parse(raw)
  } catch {
    value = null
  }
  const stored = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  return {
    notebookId: typeof stored.notebookId === 'string' && stored.notebookId !== '' ? stored.notebookId : null,
    locale: isLocale(stored.locale) ? stored.locale : null,
  }
}
