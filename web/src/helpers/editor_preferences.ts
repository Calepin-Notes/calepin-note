/**
 * Editor preferences kept on the device (SPEC §8.2): display mode, line
 * wrapping, line numbers, reading width, the title lookup of pasted
 * addresses and the GitHub code snippets. Each parser accepts anything
 * stored and falls back to the default.
 */
export const editorModes = ['editor', 'preview', 'split'] as const
export type EditorMode = (typeof editorModes)[number]

/**
 * `all`: every line wraps; `prose`: tables and code blocks never wrap;
 * `smart` (default): everything wraps except the table or code block under
 * the cursor.
 */
export const wrapModes = ['smart', 'all', 'prose'] as const
export type WrapMode = (typeof wrapModes)[number]

export const readingWidths = ['narrow', 'medium', 'full'] as const
export type ReadingWidth = (typeof readingWidths)[number]

export interface EditorPreferences {
  mode: EditorMode
  wrap: WrapMode
  lineNumbers: boolean
  readingWidth: ReadingWidth
  /** Send a pasted web address to the server to read the title of its page. */
  fetchUrlTitles: boolean
  /** Show the code behind a GitHub link alone in its paragraph (the device asks GitHub for it). */
  githubSnippets: boolean
}

export const defaultEditorPreferences: EditorPreferences = {
  mode: 'editor',
  wrap: 'smart',
  lineNumbers: false,
  readingWidth: 'medium',
  fetchUrlTitles: true,
  githubSnippets: true,
}

function pick<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.find((item) => item === value) ?? fallback
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function parseObject(raw: string | null): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(raw ?? 'null')
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

export function parseEditorPreferences(raw: string | null): EditorPreferences {
  const value = parseObject(raw)
  const defaults = defaultEditorPreferences
  return {
    mode: pick(editorModes, value.mode, defaults.mode),
    wrap: pick(wrapModes, value.wrap, defaults.wrap),
    lineNumbers: flag(value.lineNumbers, defaults.lineNumbers),
    readingWidth: pick(readingWidths, value.readingWidth, defaults.readingWidth),
    fetchUrlTitles: flag(value.fetchUrlTitles, defaults.fetchUrlTitles),
    githubSnippets: flag(value.githubSnippets, defaults.githubSnippets),
  }
}

/** Ctrl/Cmd+E: preview alone, or back to the editor. */
export function togglePreview(mode: EditorMode): EditorMode {
  return mode === 'preview' ? 'editor' : 'preview'
}

/** Ctrl/Cmd+P: side by side, or back to the editor. */
export function toggleSplit(mode: EditorMode): EditorMode {
  return mode === 'split' ? 'editor' : 'split'
}
