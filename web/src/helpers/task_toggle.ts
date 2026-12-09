import { isFenceLine } from './headings'

/**
 * Checking a task in the preview checks it in the Markdown source: the
 * task marker of the given line (1-based) flips between `[ ]` and `[x]`.
 * Returns the body unchanged when the line holds no task.
 */
const taskMarker = /^(\s*(?:>\s*)*(?:[-*+]|\d{1,9}[.)])\s+\[)([ xX])(\])/

export function toggleTaskLine(body: string, line: number): string {
  const lines = body.split('\n')
  const text = lines[line - 1]
  if (text === undefined || !taskMarker.test(text)) return body
  lines[line - 1] = text.replace(
    taskMarker,
    (_, open: string, mark: string, close: string) => `${open}${mark === ' ' ? 'x' : ' '}${close}`
  )
  return lines.join('\n')
}

export interface NoteTask {
  /** 1-based line number in the body. */
  line: number
  text: string
  done: boolean
}

const taskLine = /^\s*(?:>\s*)*(?:[-*+]|\d{1,9}[.)])\s+\[([ xX])\]\s*(.*)$/

/**
 * Tasks of a note body (`- [ ] …`), outside fenced code blocks, for the
 * command palette (SPEC §8.5).
 */
export function noteTasks(body: string): NoteTask[] {
  const lines = body.split('\n')
  const fenced = fencedLines(lines)
  return lines.flatMap((text, index) => {
    const match = fenced[index] ? null : taskLine.exec(text)
    return match ? [{ line: index + 1, text: (match[2] ?? '').trim(), done: match[1] !== ' ' }] : []
  })
}

/** For each line, whether it belongs to a fenced code block (its fences included). */
export function fencedLines(lines: readonly string[]): boolean[] {
  return lines.reduce<{ open: boolean; flags: boolean[] }>(
    (scan, text) => {
      const fence = isFenceLine(text)
      // Appended in place: copying the list on every line would be quadratic on long notes.
      scan.flags.push(scan.open || fence)
      return { open: fence ? !scan.open : scan.open, flags: scan.flags }
    },
    { open: false, flags: [] }
  ).flags
}
