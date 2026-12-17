import { fuzzyFilter } from './fuzzy'
import type { Contribution, PluginListItem, PluginPaletteSource } from './plugin_contributions'

/**
 * Command palette (SPEC §8.5): one list of commands, notebooks, tags, and
 * headings and tasks of the open note, searched with the fuzzy matcher. A
 * leading prefix narrows it to one kind: `>` commands, `/` notebooks,
 * `#` tags, `@` headings and tasks. Sources of the desktop app's plugins
 * (#211) add items of kind `plugin`, listed without a prefix only.
 */
export type PaletteKind = 'command' | 'notebook' | 'tag' | 'heading' | 'task' | 'plugin'

export const paletteKinds: readonly PaletteKind[] = [
  'command',
  'notebook',
  'tag',
  'heading',
  'task',
  'plugin',
]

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
  /** A plugin's item: the key of its source and the name shown next to it. */
  source?: { key: string; name: string }
}

/** The items a plugin's source listed, as palette items. */
export function pluginPaletteItems(
  source: Contribution<PluginPaletteSource>,
  items: readonly PluginListItem[]
): PaletteItem[] {
  const origin = { key: source.key, name: source.value.name }
  return items.map((item) => ({
    key: `plugin:${source.key}:${item.id}`,
    kind: 'plugin',
    target: item.id,
    label: item.label,
    source: origin,
  }))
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
