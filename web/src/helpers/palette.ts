import { fuzzyFilter } from './fuzzy'

/**
 * Command palette (SPEC §8.5): one list of commands, notebooks, tags, and
 * headings and tasks of the open note, searched with the fuzzy matcher. A
 * leading prefix narrows it to one kind: `>` commands, `/` notebooks,
 * `#` tags, `@` headings and tasks.
 */
export type PaletteKind = 'command' | 'notebook' | 'tag' | 'heading' | 'task'

export const paletteKinds: readonly PaletteKind[] = ['command', 'notebook', 'tag', 'heading', 'task']

export interface PaletteItem {
  /** Unique across kinds (`notebook:…`). */
  key: string
  kind: PaletteKind
  /** What the item points to: a command id, a notebook or tag id, a line number. */
  target: string
  /** Note a heading or a task was listed from: its line is revealed there. */
  noteId?: string
  label: string
  /** Bindings in effect for a command. */
  bindings?: readonly string[]
  /** Heading level, done state of a task. */
  level?: number
  done?: boolean
}

export const palettePrefixes: Record<string, readonly PaletteKind[]> = {
  '>': ['command'],
  '/': ['notebook'],
  '#': ['tag'],
  '@': ['heading', 'task'],
}

export interface PaletteQuery {
  kinds: readonly PaletteKind[]
  text: string
}

/** Splits an optional prefix from the searched text. */
export function parsePaletteQuery(query: string): PaletteQuery {
  const trimmed = query.trimStart()
  const kinds = palettePrefixes[trimmed.charAt(0)]
  return kinds ? { kinds, text: trimmed.slice(1).trim() } : { kinds: paletteKinds, text: trimmed.trim() }
}

export const paletteLimit = 50

/** Items matching the query, best first, at most `limit`. */
export function searchPalette(
  items: readonly PaletteItem[],
  query: string,
  limit = paletteLimit
): PaletteItem[] {
  const { kinds, text } = parsePaletteQuery(query)
  const candidates = items.filter((item) => kinds.includes(item.kind))
  return fuzzyFilter(candidates, text, (item) => item.label).slice(0, limit)
}
