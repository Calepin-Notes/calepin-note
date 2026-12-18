import { sortModes, type SortMode } from './note_filters'

/**
 * Parsers of small UI preferences kept in localStorage. Each one accepts
 * anything and falls back to a safe default.
 */

function parseJson(raw: string | null): unknown {
  try {
    return JSON.parse(raw ?? 'null')
  } catch {
    return null
  }
}

export function parseSortMode(raw: string | null): SortMode {
  const value = parseJson(raw)
  return sortModes.find((mode) => mode === value) ?? 'updated'
}

/** A stored on/off preference; anything else than a boolean gives `fallback`. */
export function parseFlag(raw: string | null, fallback: boolean): boolean {
  const value = parseJson(raw)
  return typeof value === 'boolean' ? value : fallback
}

export function parseIdList(raw: string | null): string[] {
  const value = parseJson(raw)
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

export function parseOptionalId(raw: string | null): string | null {
  const value = parseJson(raw)
  return typeof value === 'string' ? value : null
}

/**
 * localStorage key of a preference, kept apart per user so that two accounts
 * on one device do not share their workspace or expanded notebooks. Signed
 * out (no user), the shared key is used: nothing personal is shown then.
 */
export function preferenceKey(userId: string | null, name: string): string {
  return userId ? `${name}.${userId}` : name
}
