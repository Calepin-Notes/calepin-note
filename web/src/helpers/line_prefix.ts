/**
 * Block markers at the start of a line (headings, lists, tasks, quotes),
 * for the formatting toolbar and the slash commands (SPEC §8.2).
 */
export const lineKinds = ['h1', 'h2', 'h3', 'bullet', 'ordered', 'task', 'quote'] as const
export type LineKind = (typeof lineKinds)[number]

const prefixPattern = /^(\s*)(#{1,6}\s+|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d{1,9}[.)]\s+|>\s?)?/

const kindPatterns: [LineKind, RegExp][] = [
  ['task', /^[-*+]\s+\[[ xX]\]\s+$/],
  ['bullet', /^[-*+]\s+$/],
  ['ordered', /^\d{1,9}[.)]\s+$/],
  ['quote', /^>\s?$/],
  ['h1', /^#\s+$/],
  ['h2', /^##\s+$/],
  ['h3', /^###\s+$/],
]

interface SplitLine {
  indent: string
  marker: string
  text: string
}

export function splitLine(line: string): SplitLine {
  const match = prefixPattern.exec(line)
  const indent = match?.[1] ?? ''
  const marker = match?.[2] ?? ''
  return { indent, marker, text: line.slice(indent.length + marker.length) }
}

/** Kind of block a line currently is, or `null` for a paragraph line. */
export function lineKindOf(line: string): LineKind | null {
  const { marker } = splitLine(line)
  return kindPatterns.find(([, pattern]) => pattern.test(marker))?.[0] ?? null
}

function markerFor(kind: LineKind, index: number): string {
  const markers: Record<LineKind, string> = {
    h1: '# ',
    h2: '## ',
    h3: '### ',
    bullet: '- ',
    ordered: `${index + 1}. `,
    task: '- [ ] ',
    quote: '> ',
  }
  return markers[kind]
}

/**
 * Line with its marker replaced by `kind`'s; `index` numbers ordered items.
 * When the line already is of that kind, the marker is removed (toggle).
 * Headings never keep their indentation.
 */
export function applyLineKind(line: string, kind: LineKind, index = 0): string {
  const { indent, text } = splitLine(line)
  if (lineKindOf(line) === kind) return indent + text
  const keepIndent = kind.startsWith('h') ? '' : indent
  return keepIndent + markerFor(kind, index) + text
}
